#!/usr/bin/env node

/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BuiltSuiteInterface } from '@host/transform';
import type { ConfigInterface } from '@config/interfaces/config.interface';
import type { ReporterConstructorType, ReporterInterface } from '@report/interfaces/reporter.interface';

/**
 * Imports
 */

import { watch } from 'node:fs';
import { runSuites } from '@host/runner';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { buildSuites } from '@host/transform';
import { helpText, parseCli } from '@host/cli';
import { writeCoverage } from '@coverage/report';
import { CoverageCollector } from '@coverage/coverage';
import { DefaultReporter } from '@report/default.reporter';
import { discover, matcher, toPosix } from '@host/discovery';
import { cursor, erase, strip, xterm } from '@remotex-labs/xansi';
import { JsonReporter, JunitReporter } from '@report/file.reporter';
import { defaultConfigPath, loadConfigFile, resolveConfig } from '@config/config';

/**
 * Writes a message to stderr, without colors unless stderr is a terminal.
 *
 * @param text - The message
 *
 * @since 2.0.0
 */

function report(text: string): void {
    process.stderr.write(`${ process.stderr.isTTY && !process.env.NO_COLOR ? text : strip(text) }\n`);
}

/**
 * Creates the reporter that the configuration names.
 *
 * @param config - The configuration of the run
 * @returns The reporter
 *
 * @remarks
 * Any name other than `default`, `json`, and `junit` is the path of a module
 * whose default export is a reporter class.
 *
 * @since 2.0.0
 */

async function createReporter(config: ConfigInterface): Promise<ReporterInterface> {
    if (config.reporter === 'default') return new DefaultReporter(config);
    if (config.reporter === 'json') return new JsonReporter(config);
    if (config.reporter === 'junit') return new JunitReporter(config);

    const module = await import(pathToFileURL(resolve(config.reporter)).href);
    const Reporter = <ReporterConstructorType> (module.default ?? module);

    return new Reporter(config);
}

/**
 * Builds and runs a set of specs once.
 *
 * @param specs - The absolute paths of the specs
 * @param config - The configuration of the run
 * @param cacheDir - The cache folder
 * @returns The built suites and whether the run passed
 *
 * @since 2.0.0
 */

async function runOnce(specs: Array<string>, config: ConfigInterface, cacheDir: string): Promise<{ suites: Array<BuiltSuiteInterface>; passed: boolean }> {
    const suites = await buildSuites(specs, config.build, cacheDir);
    const reporter = await createReporter(config);
    const collector = config.coverage.enabled ? new CoverageCollector(config.coverage, process.cwd()) : undefined;
    const summary = await runSuites(suites, config, reporter, collector && ((raw, mapper): void => collector.add(raw, mapper)));

    let passed = summary.failedSuites === 0;
    if (collector) {
        const stream = config.reporter === 'default' ? process.stdout : process.stderr;
        const write = (text: string): boolean => stream.write(stream.isTTY && !process.env.NO_COLOR ? text : strip(text));
        const failures = writeCoverage(collector, config.coverage, write);
        for (const failure of failures) report(xterm.red(failure));
        if (failures.length) passed = false;
    }

    return { suites, passed };
}

/**
 * Reruns the affected suites whenever a file changes, until the process is stopped.
 *
 * @param config - The configuration of the run
 * @param cacheDir - The cache folder
 * @param first - The suites of the first run
 *
 * @remarks
 * A change to a spec, or to any file that a spec bundles, reruns that spec.
 * A new file that matches `files` runs as a new spec.
 * Changes within 100 ms batch into one run.
 *
 * @since 2.0.0
 */

function watchMode(config: ConfigInterface, cacheDir: string, first: Array<BuiltSuiteInterface>): void {
    const cwd = process.cwd();
    const ignored = matcher(config.exclude);
    const isSpec = matcher(config.files);
    let suites = first;
    let changed = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;

    const rerun = async (): Promise<void> => {
        if (running) return;
        running = true;
        const files = changed;
        changed = new Set();

        const affected = new Set(suites.filter(suite => suite.inputs.some(input => files.has(input))).map(suite => suite.source));
        for (const file of files) if (isSpec(toPosix(file.slice(cwd.length + 1)))) affected.add(file);

        if (affected.size) {
            if (process.stdout.isTTY) process.stdout.write(erase.screen() + erase.scrollback() + cursor.to(1, 1));
            const specs = discover(cwd, config.files, config.exclude, config.suites).filter(spec => affected.has(spec));
            const result = await runOnce(specs, config, cacheDir);
            const fresh = new Map(result.suites.map(suite => [ suite.source, suite ]));
            suites = [ ...suites.filter(suite => !fresh.has(suite.source)), ...fresh.values() ];
            process.stdout.write(xterm.gray('\nWatching for changes...\n'));
        }

        running = false;
        if (changed.size) await rerun();
    };

    watch(cwd, { recursive: true }, (_, name) => {
        if (!name || ignored(toPosix(name))) return;
        changed.add(join(cwd, name));
        clearTimeout(timer);
        timer = setTimeout(rerun, 100);
    });

    process.stdout.write(xterm.gray('\nWatching for changes...\n'));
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
    const cli = parseCli(process.argv.slice(2));
    if (cli.help) return void process.stdout.write(`${ helpText }\n`);
    if (cli.version) return void process.stdout.write(`${ __VERSION }\n`);

    const cwd = process.cwd();
    const cacheDir = join(cwd, 'node_modules', '.cache', 'xjet');
    const file = await loadConfigFile(cli.config ? resolve(cli.config) : defaultConfigPath(cwd), cacheDir);
    const config = resolveConfig(file, cli.values);

    const specs = discover(cwd, config.files, config.exclude, config.suites);
    if (specs.length === 0 && !config.watch) {
        report(`${ xterm.red('No spec files found.') } ${ xterm.gray(`files: ${ config.files.join(', ') }`) }`);
        process.exitCode = 1;

        return;
    }

    const { suites, passed } = await runOnce(specs, config, cacheDir);
    if (config.watch) return watchMode(config, cacheDir, suites);
    process.exitCode = passed ? 0 : 1;
}

main().catch((error: Error) => {
    report(`${ xterm.red.bold('xJet:') } ${ error.message }`);
    process.exitCode = 2;
});
