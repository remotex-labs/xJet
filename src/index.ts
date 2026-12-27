/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { ArgumentsInterface } from '@argv/interfaces/argv-module.interface';
import type { RunResultInterface } from '@watch/interfaces/watch-module.interface';
import type { DescribeDirectiveInterface, ExpectType, HookDirectiveType, TestDirectiveInterface, XJetInterface } from '@runtime/interfaces/api.interface';

/**
 * Imports
 */

import { resolve } from 'path';
import { url } from 'inspector';
import { xterm } from '@remotex-labs/xansi';
import { ArgvModule } from '@argv/argv.module';
import { WatchModule } from '@watch/watch.module';
import { changedFiles } from '@providers/git.provider';
import { ReportsModule } from '@reports/reports.module';
import { RunnerService } from '@services/runner.service';
import { specsProvider } from '@providers/specs.provider';
import { buildSpecs } from '@services/transpiler.service';
import { isMainModule } from '@components/entry.component';
import { CoverageModule } from '@coverage/coverage.module';
import { configFileProvider } from '@providers/config-file.provider';

/**
 * Exports types
 */

export type { Options } from 'yargs';
export type * from '@interfaces/configuration.interface';
export type * from '@argv/interfaces/argv-module.interface';
export type * from '@runtime/interfaces/api.interface';
export type * from '@reports/interfaces/reports-module.interface';
export type * from '@providers/interfaces/stack-provider.interface';
export type * from '@services/interfaces/runner-service.interface';
export type { MockState } from '@runtime/states/mock.state';
export type { ModuleFactoryType } from '@runtime/mock/module.mock';
export type { DeepPartialType } from '@runtime/states/interfaces/mock-state.interface';
export type { MockOfType, SpyOfType } from '@runtime/mock/interfaces/fn-mock.interface';

/**
 * Exports
 */

export { COVERAGE_REPORTERS } from '@constants/coverage.constant';
export { decodeEvent, encodeError, encodeEvent } from '@components/protocol.component';


/**
 * Globals
 */

declare global {
    /**
     * The parsed command line, which a config file reads, the options of its `userArgv` included.
     *
     * @remarks
     * Defined only while the config file runs.
     * The first run, which collects `userArgv`, sees it empty.
     *
     * @example
     * ```ts
     * export default { reporter: $argv.ci ? 'junit' : 'default' } satisfies xJetConfig;
     * ```
     *
     * @since 2.0.0
     */

    const $argv: ArgumentsInterface;

    /**
     * The mocks, stubs, fake timers, and log methods of a spec.
     *
     * @remarks
     * The runtime puts it on the global of every suite, so a spec uses it without an import.
     *
     * @example
     * ```ts
     * xJet.mock(readFileSync).mockReturnValue('text');
     * readFileSync('a.txt'); // 'text'
     * ```
     *
     * @see XJetInterface
     * @since 1.0.0
     */

    const xJet: XJetInterface;

    /**
     * Declares a test, the same as `test`.
     *
     * @remarks
     * It takes the same modifiers as `test`, so `it.skip` and `test.skip` are the same call.
     *
     * @example
     * ```ts
     * it('adds', () => expect(1 + 1).toBe(2)); // passes
     * ```
     *
     * @since 1.0.0
     */

    const it: TestDirectiveInterface;

    /**
     * Declares a test, with `.skip`, `.only`, `.todo`, `.failing`, and `.each`.
     *
     * @remarks
     * A test that returns a promise ends when the promise settles, within the `timeout` of the run.
     *
     * @example
     * ```ts
     * test('adds', () => expect(1 + 1).toBe(2)); // passes
     * ```
     *
     * @since 1.0.0
     */

    const test: TestDirectiveInterface;

    /**
     * Asserts on a value, from `@remotex-labs/xjet-expect`.
     *
     * @remarks
     * A failed assertion throws, and the message carries the formatted difference.
     *
     * @example
     * ```ts
     * expect([ 1, 2 ]).toEqual([ 1, 2 ]); // passes
     * ```
     *
     * @since 1.0.0
     */

    const expect: ExpectType;

    /**
     * Groups tests, with `.skip`, `.only`, and `.each`.
     *
     * @remarks
     * The name of each group goes in front of the names of its tests, and its hooks apply to every test inside it.
     *
     * @example
     * ```ts
     * describe('parser', () => test('reads', () => {})); // the test is named parser > reads
     * ```
     *
     * @since 1.0.0
     */

    const describe: DescribeDirectiveInterface;

    /**
     * Runs once before the first test of its `describe`.
     *
     * @remarks
     * An error that it throws fails every test of its `describe`.
     *
     * @example
     * ```ts
     * beforeAll(() => (server = start())); // runs once
     * ```
     *
     * @since 1.0.0
     */

    const beforeAll: HookDirectiveType;

    /**
     * Runs once after the last test of its `describe`.
     *
     * @remarks
     * An error that it throws goes on the suite, since every test of its `describe` has already ended.
     *
     * @example
     * ```ts
     * afterAll(() => server.close()); // runs once
     * ```
     *
     * @since 1.0.0
     */

    const afterAll: HookDirectiveType;

    /**
     * Runs before each test of its `describe`.
     *
     * @remarks
     * The hooks of the outer `describe` blocks run first.
     *
     * @example
     * ```ts
     * beforeEach(() => (count = 0)); // runs before every test
     * ```
     *
     * @since 1.0.0
     */

    const beforeEach: HookDirectiveType;

    /**
     * Runs after each test of its `describe`.
     *
     * @remarks
     * The hooks of the inner `describe` blocks run first.
     *
     * @example
     * ```ts
     * afterEach(() => xJet.restoreAllMocks()); // runs after every test
     * ```
     *
     * @since 1.0.0
     */

    const afterEach: HookDirectiveType;

    /**
     * Fails the running test, with a message or an error.
     *
     * @param error - The reason: a message, an error, or any value, `fail() was called.` by default
     *
     * @remarks
     * It always throws, so the code after it never runs.
     * An error, such as one that a `catch` caught, is thrown as it is, so the test keeps its type, message, and stack.
     * A message, or any other value formatted as `console.log` prints it, becomes an error named `FailError`.
     *
     * @example
     * ```ts
     * test('reads', () => fail('not written yet'));         // fails with not written yet
     * test('loads', () => fail(new TypeError('no config'))); // fails with that TypeError
     * test('saves', () => fail({ status: 500 }));           // fails with { status: 500 }
     * ```
     *
     * @since 2.0.0
     */

    function fail(error?: unknown): never;
}

/**
 * Runs xJet from the command line.
 *
 * @param argv - The arguments, `process.argv` by default
 * @returns A promise that resolves after the run, or once watch mode starts
 *
 * @throws Error - When a flag or a value of the config file is invalid, or no spec matches,
 * which the command reports and exits with code `2`
 *
 * @remarks
 * The command line is read in two passes, as xBuild reads it.
 * The first pass takes only `--config`, so the config file can load and declare the project's own options,
 * and the second parses every option strictly.
 * `--help` and `--version` print and end the process, as yargs does.
 * The exit code is `0` when the run passed and `1` when a suite or a coverage threshold failed.
 * With `--watch`, the first run is followed by a watch that reruns the specs that each change affects.
 *
 * @example
 * ```ts
 * await main([ 'node', 'xjet', 'src/parser', '--coverage' ]);
 * ```
 *
 * @since 2.0.0
 */

export async function main(argv: Array<string> = process.argv): Promise<void> {
    const { config: path } = new ArgvModule().parseConfigFile(argv);
    const configFile = resolve(path);
    let { config } = configFileProvider(configFile, argv);
    const specs = specsProvider(config.files, config.paths);
    if (specs.length === 0 && !config.watch) throw new Error('No spec file matches the files and paths of the run.');
    debugMode(config, specs.length);

    const changed = config.changed || config.changedSince !== undefined ? changedFiles(config.changedSince) : undefined;
    const first = await run(config, specs, changed);
    if (!config.watch) return void (process.exitCode = first.passed ? 0 : 1);

    new WatchModule().start(first, {
        configFile,
        config: () => config,
        run: (paths: Array<string>) => run(config, paths),
        reload: async (): Promise<void> => void ({ config } = configFileProvider(configFile, argv))
    });
}

/**
 * Settles debug mode for a run, which turns itself on for a debugger attached to a single spec.
 *
 * @param config - The configuration of the run, which this updates
 * @param specs - How many spec files the run found
 *
 * @throws Error - When a local `--debug` run finds several spec files, or runs in watch mode
 *
 * @remarks
 * A local debugged run executes its spec in the main process, where the debugger is,
 * and the top-level names of a bundle stay in that process once the spec ran.
 * A second spec, or a rerun of the same one, could then call the names that the first one left behind,
 * so a local debugged run takes one spec file and no watch mode.
 * An inspector attached to a local run of one spec turns the mode on, unless `--no-debug` turned it off.
 * A remote runner runs each suite in its own script, so these limits do not apply to it.
 *
 * @since 2.0.0
 */

function debugMode(config: ConfigInterface, specs: number): void {
    if (config.testRunners?.length) return;
    if (config.debug === undefined && specs === 1 && url() !== undefined) config.debug = true;
    if (!config.debug) return;

    if (specs > 1) throw new Error(`--debug runs one spec file in the main process, and ${ specs } match. Narrow the run to one file, such as xjet src/a.spec.ts --debug.`);
    if (config.watch) throw new Error('--debug runs the spec in the main process, which cannot rerun it, so it does not combine with --watch.');
}

/**
 * Builds, runs, and reports a set of specs once, with their coverage when the configuration turns it on.
 *
 * @param config - The configuration of the run
 * @param specs - The absolute paths of the specs
 * @param changed - The changed files of `--changed` or `--changedSince`, which narrow the run to the specs they affect
 * @returns The built specs, the specs that failed, and whether the whole run passed
 *
 * @remarks
 * The run fails when a suite fails or a coverage threshold is not met.
 * With changed files, a spec runs only when it changed or a file that it bundles changed,
 * and every spec is still built and returned, so watch mode knows the inputs of all of them.
 * Watch mode calls it again for every change, with only the specs that the change affects.
 *
 * @since 2.0.0
 */

async function run(config: ConfigInterface, specs: Array<string>, changed?: Set<string>): Promise<RunResultInterface> {
    const runner = new RunnerService(config);
    const reports = new ReportsModule(config);
    const coverage = new CoverageModule(config);
    const service = await coverage.start();
    const build = service ? { treeShaking: false, ...config.build, plugins: [ ...config.build.plugins ?? [], service.plugin() ] } : config.build;

    await reports.load(runner);
    coverage.attach(runner);
    const suites = await buildSpecs(specs, build);
    const summary = await runner.run(changed ? suites.filter(suite => changed.has(suite.path) || suite.inputs.some(input => changed.has(input))) : suites);
    await reports.end(summary);

    let passed = summary.failedSuites === 0;
    if (service?.collector.files.size === 0 && !config.coverageAll) {
        process.stderr.write(`${ xterm.yellow('Coverage was not collected: no source file that the specs import matches coverageInclude.') }\n`);
    } else if (service) {
        const stream = config.reporter === 'default' ? process.stdout : process.stderr;
        const failures = service.write(text => stream.write(text));
        for (const failure of failures) process.stderr.write(`${ xterm.red(failure) }\n`);
        passed &&= failures.length === 0;
    }

    return { suites, passed, failed: summary.suites.filter(suite => suite.failed).map(suite => suite.source) };
}

/**
 * Reports an error that stopped the command, and sets the exit code to `2`.
 *
 * @param error - The error
 *
 * @remarks
 * Code `2` tells a run that could not start apart from one whose tests failed, which exits with `1`.
 *
 * @since 2.0.0
 */

function fail(error: Error): void {
    process.stderr.write(`${ xterm.red.bold('xJet:') } ${ error.message }\n`);
    process.exitCode = 2;
}

/**
 * Runs the command when Node.js was started with this file, the ES module form of `require.main === module`.
 *
 * @remarks
 * The same file is the library entry and the `xjet` command,
 * so importing `@remotex-labs/xjet` never parses the command line or starts a run.
 * {@link isMainModule} resolves links, since a package manager starts the command through `node_modules/.bin`.
 * An error that stops the run goes to {@link fail}, which reports it and sets the exit code to `2`.
 *
 * @see fail
 * @see isMainModule
 *
 * @since 2.0.0
 */

if (isMainModule(import.meta.url)) main().catch(fail);
