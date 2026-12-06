#!/usr/bin/env node

/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { RunResultInterface } from '@watch/interfaces/watch-module.interface';

/**
 * Imports
 */

import { resolve } from 'node:path';
import { ArgvModule } from '@argv/argv.module';
import { inject } from '@remotex-labs/xinject';
import { WatchModule } from '@watch/watch.module';
import { strip, xterm } from '@remotex-labs/xansi';
import { discover } from '@providers/specs.provider';
import { ReportsModule } from '@reports/reports.module';
import { RunnerService } from '@services/runner.service';
import { CoverageModule } from '@coverage/coverage.module';
import { loadConfigFile } from '@providers/config-file.provider';
import { TranspilerService } from '@services/transpiler.service';
import { resolveConfig } from '@components/configuration.component';
import { ConfigurationService } from '@services/configuration.service';

/**
 * Writes a message to stderr, without colors when `NO_COLOR` is set.
 *
 * @param text - The message
 *
 * @since 2.0.0
 */

function report(text: string): void {
    process.stderr.write(`${ process.env.NO_COLOR ? strip(text) : text }\n`);
}

/**
 * Writes text to stdout, without colors when `NO_COLOR` is set.
 *
 * @param text - The text
 *
 * @since 2.0.0
 */

function print(text: string): void {
    process.stdout.write(process.env.NO_COLOR ? strip(text) : text);
}

/**
 * Builds and runs a set of specs once, then reports them and their coverage.
 *
 * @param specs - The absolute paths of the specs
 * @returns The built suites, the failed specs, and whether the run passed
 *
 * @since 2.0.0
 */

async function runOnce(specs: Array<string>): Promise<RunResultInterface> {
    const config = inject(ConfigurationService).getValue();
    const coverage = inject(CoverageModule);
    const reports = inject(ReportsModule);

    const suites = await inject(TranspilerService).build(specs);
    coverage.collector.reset();

    const summary = await inject(RunnerService).run(suites);
    await reports.end(summary);

    let passed = summary.failedSuites === 0;
    if (config.coverage.enabled && config.testRunners?.length) {
        report(xterm.yellow('Coverage was not collected: it comes from V8 in local workers, and these suites ran on remote runners.'));
    } else if (config.coverage.enabled && coverage.collector.files.size === 0) {
        report(xterm.yellow('Coverage was not collected: no source file that the specs import matches coverage.include (collectCoverageFrom).'));
    } else if (config.coverage.enabled) {
        const stream = config.reporter === 'default' ? process.stdout : process.stderr;
        const failures = coverage.write(text => (stream === process.stdout ? print(text) : report(text.trimEnd())));
        for (const failure of failures) report(xterm.red(failure));
        if (failures.length) passed = false;
    }

    return { suites, passed, failed: summary.suites.filter(suite => suite.failed).map(suite => suite.source) };
}

/**
 * Runs xJet from the command line.
 *
 * @remarks
 * Exits with `0` when every suite passed, `1` when a test, suite, or coverage threshold failed,
 * and `2` when the run could not start, such as for an unknown flag or a broken config file.
 *
 * @since 1.0.0
 */

async function main(): Promise<void> {
    const argv = inject(ArgvModule);
    const { config: configPath } = argv.parseConfigFile(process.argv);
    const args = argv.enhancedParse(process.argv);

    const configuration = inject(ConfigurationService);
    const file = await loadConfigFile(resolve(configPath), inject(TranspilerService).cacheDir);
    configuration.set(resolveConfig(file, argv.toConfig(args)));

    const cwd = process.cwd();
    const config = configuration.getValue();
    const specs = discover(cwd, config.files, config.exclude, config.suites);
    if (specs.length === 0 && !config.watch) {
        report(`${ xterm.red('No spec files found.') } ${ xterm.gray(`files: ${ config.files.join(', ') }`) }`);
        process.exitCode = 1;

        return;
    }

    await inject(ReportsModule).load();
    if (config.coverage.enabled) inject(CoverageModule).attach();

    const result = await runOnce(specs);
    if (config.watch) {
        const cacheDir = inject(TranspilerService).cacheDir;

        return inject(WatchModule).start(result, {
            configFile: configPath,
            run: runOnce,
            reload: async () => configuration.set(resolveConfig(await loadConfigFile(resolve(configPath), cacheDir), argv.toConfig(args)))
        });
    }

    process.exitCode = result.passed ? 0 : 1;
}

main().catch((error: Error) => {
    report(`${ xterm.red.bold('xJet:') } ${ error.message }`);
    process.exitCode = 2;
});
