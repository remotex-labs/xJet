/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Key } from 'readline';
import type { BuiltSpecInterface } from '@services/interfaces/transpiler-service.interface';
import type { RunResultInterface, WatchHandlersInterface } from '@watch/interfaces/watch-module.interface';

/**
 * Imports
 */

import { relative, resolve } from 'path';
import { emitKeypressEvents } from 'readline';
import { specsProvider } from '@providers/specs.provider';
import { WatchKeys } from '@watch/constants/watch.constant';
import { createMatcher, toPosix } from '@remotex-labs/xglob';
import { WatchService } from '@watch/services/watch.service';
import { cursor, erase, strip, xterm } from '@remotex-labs/xansi';

/**
 * The watch mode, which keeps xJet running and reruns specs as files change, the way xBuild's watch mode rebuilds.
 *
 * @remarks
 * A change to a spec, or to any file that a spec bundles, reruns that spec,
 * and a new file that matches the `files` globs runs as a new spec.
 * A change to the config file reloads it, applies the command line over it again, and runs every spec.
 * Each rerun clears the screen and says why it runs, such as `2 files changed`.
 *
 * On a terminal, single keys drive it without Enter, and `h` lists them.
 * Runs never overlap: a change during a run waits for it to finish, while a key during a run is ignored,
 * except Ctrl+C, which always quits.
 * Without a terminal, it only reruns on changes.
 *
 * @example
 * ```ts
 * new WatchModule().start(first, { configFile, config: () => config, run, reload });
 * // ◌ watching · passing · press h for shortcuts
 * ```
 *
 * @since 2.0.0
 */

export class WatchModule {
    /**
     * The latest build of every spec, which tells what each one bundles.
     *
     * @since 2.0.0
     */

    private suites: Array<BuiltSpecInterface> = [];

    /**
     * The specs that failed in their latest run.
     *
     * @since 2.0.0
     */

    private failed = new Set<string>();

    /**
     * Whether no spec fails and the latest run passed, which decides the exit code.
     *
     * @since 2.0.0
     */

    private passed = true;

    /**
     * The chain of queued steps, which the next step waits for.
     *
     * @since 2.0.0
     */

    private queue = Promise.resolve();

    /**
     * Whether a step is running now, which makes the shortcuts ignore their keys.
     *
     * @since 2.0.0
     */

    private busy = false;

    /**
     * The callbacks and the config file that the CLI handed over.
     *
     * @since 2.0.0
     */

    private handlers?: WatchHandlersInterface;

    /**
     * The service that reports the changed files of the project, which start a run.
     *
     * @since 2.0.0
     */

    private readonly watcher = new WatchService();

    /**
     * Starts watching after the first run.
     *
     * @param first - The result of the first run
     * @param handlers - The run, the reload, and the config file of the CLI
     *
     * @remarks
     * The shortcuts are on only when both stdin and stdout are a TTY.
     * The process then stays alive on the watcher, and only the `q` shortcut or Ctrl+C ends it.
     *
     * @example
     * ```ts
     * watch.start(first, handlers); // '◌ watching · passing · press h for shortcuts'
     * ```
     *
     * @since 2.0.0
     */

    start(first: RunResultInterface, handlers: WatchHandlersInterface): void {
        this.handlers = handlers;
        this.remember(first);

        this.watcher.subscribe(files => this.enqueue(() => this.changed(files)));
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
     * @remarks
     * It marks the module busy while the step runs, so the shortcuts stay quiet until it ends.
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
     * @remarks
     * A change to the config file reloads and runs every spec.
     * Otherwise the batch reruns each spec that bundles a changed file,
     * and each changed file outside `node_modules` that the `files` globs match.
     * A batch that affects no spec runs nothing.
     *
     * @since 2.0.0
     */

    private async changed(files: Set<string>): Promise<void> {
        const count = `${ files.size } ${ files.size === 1 ? 'file' : 'files' } changed`;
        if (files.has(resolve(this.handlers!.configFile))) return this.reload('config changed');

        const cwd = process.cwd();
        const isSpec = createMatcher([ ...this.handlers!.config().files, '!**/node_modules/**' ]);
        const affected = new Set(this.suites.filter(suite => suite.inputs.some(input => files.has(input))).map(suite => suite.path));
        for (const file of files) if (isSpec(toPosix(relative(cwd, file)))) affected.add(file);
        if (affected.size === 0) return;

        await this.run(this.specs().filter(spec => affected.has(spec)), count);
    }

    /**
     * Reloads the config file and runs every spec.
     *
     * @param reason - Why, for the announcement
     *
     * @remarks
     * The CLI reapplies the command line during the reload, and the specs are found again with the new `files`.
     *
     * @since 2.0.0
     */

    private async reload(reason: string): Promise<void> {
        await this.handlers!.reload();
        await this.run(this.specs(), reason);
    }

    /**
     * Clears the screen, announces the run, runs the specs, and shows the status line again.
     *
     * @param specs - The specs to run
     * @param reason - Why they run
     *
     * @remarks
     * An empty list prints `No spec to run.` and leaves the screen as it is.
     * The `default` reporter prints the banner when the run starts, below the reason.
     *
     * @since 2.0.0
     */

    private async run(specs: Array<string>, reason: string): Promise<void> {
        if (specs.length === 0) return this.print(xterm.yellow('\nNo spec to run.\n'));

        this.clear();
        this.print(`${ xterm.cyan('↻') } ${ xterm.gray(reason) }\n\n`);
        this.remember(await this.handlers!.run(specs));
        this.status();
    }

    /**
     * Keeps the builds and the failures of a run.
     *
     * @param result - The run result
     *
     * @remarks
     * A spec that ran replaces its earlier build and failure, and the specs that did not run keep theirs.
     *
     * @since 2.0.0
     */

    private remember(result: RunResultInterface): void {
        const fresh = new Map(result.suites.map(suite => [ suite.path, suite ]));
        this.suites = [ ...this.suites.filter(suite => !fresh.has(suite.path)), ...fresh.values() ];
        for (const source of fresh.keys()) this.failed.delete(source);
        for (const source of result.failed) this.failed.add(source);
        this.passed = this.failed.size === 0 && result.passed;
    }

    /**
     * Answers a key.
     *
     * @param key - The key that was pressed
     *
     * @remarks
     * Ctrl+C quits at any time.
     * The other keys are ignored while a step runs, and `c` and `h` act at once rather than queue.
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
                const config = this.handlers!.config();
                config.verbose = !config.verbose;
                this.print(`${ xterm.gray('verbose') } ${ config.verbose ? xterm.green('on') : xterm.yellow('off') }\n`);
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
     * @remarks
     * It reads `files` and `paths` from the current configuration, so a reload changes what it finds.
     *
     * @since 2.0.0
     */

    private specs(): Array<string> {
        const config = this.handlers!.config();

        return specsProvider(config.files, config.paths);
    }

    /**
     * Renders the list of keys.
     *
     * @returns The help text
     *
     * @remarks
     * The keys come from {@link WatchKeys}, in the order that it lists them.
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
     * @remarks
     * The line says whether everything passes or how many specs fail.
     * On a TTY it puts stdin back in raw mode and resumes it, since a run may have changed either.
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
     * @remarks
     * It does nothing when stdout is not a TTY, so piped output keeps every run.
     *
     * @since 2.0.0
     */

    private clear(): void {
        if (process.stdout.isTTY) process.stdout.write(erase.screen() + erase.scrollback() + cursor.to(1, 1));
    }

    /**
     * Ends watch mode with the exit code of the latest results.
     *
     * @remarks
     * It turns raw mode off first, so the shell gets a normal terminal back.
     * The code is `0` when everything passes and `1` otherwise.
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
     * @remarks
     * It writes to stdout, the same stream as the default reporter.
     *
     * @since 2.0.0
     */

    private print(text: string): void {
        process.stdout.write(process.env.NO_COLOR ? strip(text) : text);
    }
}
