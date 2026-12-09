/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Key } from 'node:readline';
import type { BuiltSuiteInterface } from '@services/interfaces/transpiler-service.interface';
import type { RunResultInterface, WatchHandlersInterface } from '@watch/interfaces/watch-module.interface';

/**
 * Imports
 */

import { relative, resolve } from 'node:path';
import { emitKeypressEvents } from 'node:readline';
import { discover } from '@providers/specs.provider';
import { banner } from '@components/banner.component';
import { WatchService } from '@services/watch.service';
import { ReportsModule } from '@reports/reports.module';
import { Injectable, inject } from '@remotex-labs/xinject';
import { WatchKeys } from '@watch/constants/watch.constant';
import { matcher, toPosix } from '@components/glob.component';
import { cursor, erase, strip, xterm } from '@remotex-labs/xansi';
import { ConfigurationService } from '@services/configuration.service';

/**
 * Keeps xJet running and reruns specs as files change, the way xBuild's watch mode rebuilds.
 *
 * @remarks
 * A change to a spec, or to any file that a spec bundles, reruns that spec, and a new file that matches `files`
 * runs as a new spec.
 * A change to the config file reloads it, applies the command line over it again, and runs every spec.
 * Each rerun clears the screen and says why it runs, such as `2 files changed`.
 *
 * On a terminal, single keys drive it without Enter; `h` lists them.
 * Runs never overlap: a change or a key while a run is going waits for it to finish.
 * Without a terminal, it only reruns on changes.
 *
 * @example
 * ```ts
 * inject(WatchModule).start(firstResult, { configFile, run, reload });
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class WatchModule {
    /**
     * The latest build of every spec, which tells what each one bundles.
     *
     * @since 2.0.0
     */

    private suites: Array<BuiltSuiteInterface> = [];

    /**
     * The specs that failed in their latest run, and whether everything passed.
     *
     * @since 2.0.0
     */

    private failed = new Set<string>();
    private passed = true;

    /**
     * The run in progress, which the next one waits for.
     *
     * @since 2.0.0
     */

    private queue = Promise.resolve();
    private busy = false;

    /**
     * What the CLI handed over.
     *
     * @since 2.0.0
     */

    private handlers?: WatchHandlersInterface;

    /**
     * The configuration of the run.
     *
     * @since 2.0.0
     */

    private readonly config = inject(ConfigurationService);

    /**
     * Starts watching after the first run.
     *
     * @param first - The result of the first run
     * @param handlers - The run, the reload, and the config file of the CLI
     *
     * @since 2.0.0
     */

    start(first: RunResultInterface, handlers: WatchHandlersInterface): void {
        this.handlers = handlers;
        this.remember(first);

        inject(WatchService).subscribe(files => this.enqueue(() => this.changed(files)));
        if (process.stdin.isTTY && process.stdout.isTTY) {
            emitKeypressEvents(process.stdin);
            process.stdin.on('keypress', (_: string, key?: Key) => this.key(key));
        }

        this.status();
    }

    /**
     * Runs a step after the one in progress.
     *
     * @param step - The step
     *
     * @since 2.0.0
     */

    private enqueue(step: () => Promise<void>): void {
        this.queue = this.queue.then(async () => {
            this.busy = true;
            try {
                await step();
            } finally {
                this.busy = false;
            }
        });
    }

    /**
     * Decides what a batch of changed files reruns.
     *
     * @param files - The absolute paths that changed
     *
     * @since 2.0.0
     */

    private async changed(files: Set<string>): Promise<void> {
        const count = `${ files.size } ${ files.size === 1 ? 'file' : 'files' } changed`;
        if (files.has(resolve(this.handlers!.configFile))) return this.reload('config changed');

        const cwd = process.cwd();
        const isSpec = matcher(this.config.getValue(config => config.files));
        const affected = new Set(this.suites.filter(suite => suite.inputs.some(input => files.has(input))).map(suite => suite.source));
        for (const file of files) if (isSpec(toPosix(relative(cwd, file)))) affected.add(file);
        if (affected.size === 0) return;

        await this.run(this.specs().filter(spec => affected.has(spec)), count);
    }

    /**
     * Reloads the config file and runs every spec.
     *
     * @param reason - Why, for the announcement
     *
     * @since 2.0.0
     */

    private async reload(reason: string): Promise<void> {
        await this.handlers!.reload();
        await inject(ReportsModule).load();
        await this.run(this.specs(), reason);
    }

    /**
     * Clears the screen, announces the run, runs the specs, and shows the status line again.
     *
     * @param specs - The specs to run
     * @param reason - Why they run
     *
     * @since 2.0.0
     */

    private async run(specs: Array<string>, reason: string): Promise<void> {
        if (specs.length === 0) return this.print(xterm.yellow('\nNo spec to run.\n'));

        this.clear();
        if (this.config.getValue(config => config.reporter) === 'default') this.print(banner());
        this.print(`${ xterm.cyan('↻') } ${ xterm.gray(reason) }\n\n`);
        this.remember(await this.handlers!.run(specs));
        this.status();
    }

    /**
     * Keeps the builds and the failures of a run.
     *
     * @param result - The run result
     *
     * @since 2.0.0
     */

    private remember(result: RunResultInterface): void {
        const fresh = new Map(result.suites.map(suite => [ suite.source, suite ]));
        this.suites = [ ...this.suites.filter(suite => !fresh.has(suite.source)), ...fresh.values() ];
        for (const source of fresh.keys()) this.failed.delete(source);
        for (const source of result.failed) this.failed.add(source);
        this.passed = this.failed.size === 0 && result.passed;
    }

    /**
     * Answers a key.
     *
     * @param key - The key that was pressed
     *
     * @since 2.0.0
     */

    private key(key?: Key): void {
        if (!key) return;
        if (key.ctrl && key.name === 'c') return this.quit();
        if (this.busy) return;

        switch (key.name) {
            case 'h': return this.print(this.help());
            case 'a': return this.enqueue(() => this.run(this.specs(), 'all specs'));
            case 'f': return this.enqueue(() => this.run([ ...this.failed ], 'failed specs'));
            case 'r': return this.enqueue(() => this.reload('config reloaded'));
            case 'v': return this.enqueue(async () => {
                const verbose = !this.config.getValue(config => config.verbose);
                this.config.set({ ...this.config.getValue(), verbose });
                await inject(ReportsModule).load();
                this.print(`${ xterm.gray('verbose') } ${ verbose ? xterm.green('on') : xterm.yellow('off') }\n`);
            });
            case 'c': return void (this.clear(), this.status());
            case 'q': return this.quit();
        }
    }

    /**
     * Returns every spec of the project, found again so new files count.
     *
     * @returns The absolute paths of the specs
     *
     * @since 2.0.0
     */

    private specs(): Array<string> {
        const config = this.config.getValue();

        return discover(process.cwd(), config.files, config.exclude, config.suites);
    }

    /**
     * Renders the list of keys.
     *
     * @returns The help text
     *
     * @since 2.0.0
     */

    private help(): string {
        const lines = WatchKeys.map(({ key, describe }) => `  ${ xterm.gray.dim('press') } ${ xterm.bold(key) } ${ xterm.gray.dim(`to ${ describe }`) }`);

        return `\n${ xterm.bold('Shortcuts') }\n${ lines.join('\n') }\n`;
    }

    /**
     * Shows the watching line, and takes the keys back from the screen of the last run.
     *
     * @since 2.0.0
     */

    private status(): void {
        const keys = process.stdin.isTTY && process.stdout.isTTY;
        const parts = [ `${ xterm.cyan('◌') } ${ xterm.gray('watching') }`, this.passed ? xterm.green('passing') : xterm.red(`${ this.failed.size } failing`) ];
        if (keys) parts.push(xterm.gray.dim('press h for shortcuts'));
        this.print(`\n ${ parts.join(xterm.gray.dim(' · ')) }\n`);

        if (keys) {
            process.stdin.setRawMode(true);
            process.stdin.resume();
        }
    }

    /**
     * Clears the screen and its scrollback on a terminal.
     *
     * @since 2.0.0
     */

    private clear(): void {
        if (process.stdout.isTTY) process.stdout.write(erase.screen() + erase.scrollback() + cursor.to(1, 1));
    }

    /**
     * Ends watch mode with the exit code of the latest results.
     *
     * @since 2.0.0
     */

    private quit(): void {
        if (process.stdin.isTTY) process.stdin.setRawMode(false);
        process.exit(this.passed ? 0 : 1);
    }

    /**
     * Writes text, without colors when `NO_COLOR` is set.
     *
     * @param text - The text
     *
     * @since 2.0.0
     */

    private print(text: string): void {
        process.stdout.write(process.env.NO_COLOR ? strip(text) : text);
    }
}
