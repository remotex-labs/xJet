/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BuildOptions } from 'esbuild';
import type { ArgumentsInterface, CoverageReporterType, UserExtensionType } from '@argv/interfaces/argv-module.interface';

/**
 * The options that the command line and the config file share,
 * with the meaning that {@link ArgumentsInterface} documents.
 *
 * @since 2.0.0
 */

type SharedOptionsType = 'files' | 'reporter' | 'logLevel' | 'timeout' | 'parallel' | 'bail' | 'watch' | 'verbose' | 'noStackTrace' |
    'randomize' | 'clearMocks' | 'resetMocks' | 'restoreMocks' | 'coverage' | 'coverageDirectory' | 'coverageAll' |
    'coverageInclude' | 'coverageExclude';

/**
 * The options of one coverage reporter, given as `[ name, options ]`, as in Jest.
 *
 * @remarks
 * They go in the second item of a `coverageReporters` entry, and a reporter given by its name alone takes none.
 *
 * @example
 * ```ts
 * coverageReporters: [ [ 'text', { skipFull: true } ], [ 'json', { file: 'coverage.json' } ] ]
 * ```
 *
 * @since 2.0.0
 */

export interface CoverageReporterOptionsInterface {
    /**
     * The file name of a file reporter inside the coverage directory,
     * or a file that a printed reporter writes to instead.
     *
     * @example
     * ```ts
     * [ 'json', { file: 'coverage.json' } ]
     * ```
     *
     * @since 2.0.0
     */

    file?: string;

    /**
     * The folder of an HTML report inside the coverage directory.
     *
     * @example
     * ```ts
     * [ 'html', { subdir: 'html' } ]
     * ```
     *
     * @since 2.0.0
     */

    subdir?: string;

    /**
     * Whether `text` leaves out the files whose every metric is 100%.
     *
     * @example
     * ```ts
     * [ 'text', { skipFull: true } ]
     * ```
     *
     * @since 2.0.0
     */

    skipFull?: boolean;

    /**
     * Whether `text` and `html` leave out the files that have nothing to cover.
     *
     * @example
     * ```ts
     * [ 'text', { skipEmpty: true } ]
     * ```
     *
     * @since 2.0.0
     */

    skipEmpty?: boolean;

    /**
     * The widest that the `text` table may be, the terminal width by default.
     *
     * @example
     * ```ts
     * [ 'text', { maxCols: 100 } ]
     * ```
     *
     * @since 2.0.0
     */

    maxCols?: number;
}

/**
 * A coverage reporter, by name or with its options.
 *
 * @example
 * ```ts
 * const entries: Array<CoverageReporterEntryType> = [ 'lcov', [ 'text', { skipFull: true } ] ];
 * ```
 *
 * @since 2.0.0
 */

export type CoverageReporterEntryType = CoverageReporterType | [ CoverageReporterType, CoverageReporterOptionsInterface ];

/**
 * The minimums of one coverage threshold.
 *
 * @remarks
 * A positive number is the lowest percentage,
 * and a negative number is the most items that may stay uncovered, as in Jest.
 *
 * @example
 * ```ts
 * coverageThreshold: { global: { lines: 80, branches: -10 } }
 * ```
 *
 * @since 2.0.0
 */

export interface CoverageThresholdInterface {
    /**
     * The minimum of the lines.
     *
     * @example
     * ```ts
     * { lines: 80 } // at least 80% of the lines
     * ```
     *
     * @since 2.0.0
     */

    lines?: number;

    /**
     * The minimum of the statements.
     *
     * @example
     * ```ts
     * { statements: -5 } // at most 5 statements uncovered
     * ```
     *
     * @since 2.0.0
     */

    statements?: number;

    /**
     * The minimum of the functions.
     *
     * @example
     * ```ts
     * { functions: 90 } // at least 90% of the functions
     * ```
     *
     * @since 2.0.0
     */

    functions?: number;

    /**
     * The minimum of the branches.
     *
     * @example
     * ```ts
     * { branches: -10 } // at most 10 branches uncovered
     * ```
     *
     * @since 2.0.0
     */

    branches?: number;
}

/**
 * A remote environment that runs suites for xJet, such as a sandbox server, a browser, or a device.
 *
 * @remarks
 * xJet connects every runner before the run, dispatches each suite to each runner, and disconnects them after it.
 * A dispatched suite is one self-contained script: the xJet test runtime, the bundled spec, and a call that starts it.
 * The environment runs it, ideally with `path` as its filename so stack traces map back to the sources,
 * and it must define a global `dispatch(data)` that the script calls with the bytes of every event, a `Uint8Array`.
 * The runner hands each one back to xJet unchanged, through the `connect` callback.
 * When the environment cannot run a suite, the runner hands back `encodeError(error, suiteId)` instead,
 * which fails the suite with that error at once.
 *
 * @example
 * ```ts
 * export default {
 *     testRunners: [ new TcpRunner('sandbox', 'localhost', 3000) ]
 * } satisfies xJetConfig;
 * ```
 *
 * @since 1.0.0
 */

export interface TestRunnerInterface {
    /**
     * The name that the report shows next to each suite of this runner.
     *
     * @example
     * ```ts
     * runner.name; // 'sandbox'
     * ```
     *
     * @since 1.0.0
     */

    name: string;

    /**
     * The id that `connect` receives, the name by default.
     *
     * @example
     * ```ts
     * runner.id; // 'sandbox-1', or undefined to use the name
     * ```
     *
     * @since 1.0.0
     */

    id?: string;

    /**
     * How long `connect` may take, in milliseconds, `10000` by default, where `-1` waits forever.
     *
     * @remarks
     * A runner that does not connect in time fails each of its suites with the reason, and the run goes on.
     *
     * @example
     * ```ts
     * runner.connectionTimeout; // 30000
     * ```
     *
     * @since 1.0.0
     */

    connectionTimeout?: number;

    /**
     * How long one suite may take from its dispatch to its end, in milliseconds,
     * where `-1`, the default, waits forever.
     *
     * @example
     * ```ts
     * runner.dispatchTimeout; // 60000
     * ```
     *
     * @since 1.0.0
     */

    dispatchTimeout?: number;

    /**
     * Opens the connection to the environment.
     *
     * @param onMessage - Receives every message that the environment sends back
     * @param runnerId - The id of the runner
     *
     * @remarks
     * The run waits for it, up to `connectionTimeout`.
     * A message that is not the bytes of an event, such as a string, is ignored,
     * so the environment may send other output on the same connection.
     *
     * @example
     * ```ts
     * async connect(onMessage, runnerId) {
     *     this.socket = await open(this.host, this.port);
     *     this.socket.on('data', onMessage); // every event of every suite
     * }
     * ```
     *
     * @since 2.0.0
     */

    connect(onMessage: (data: string | Uint8Array) => void, runnerId: string): Promise<void> | void;

    /**
     * Sends a suite to the environment to run.
     *
     * @param suite - The script to run, UTF-8 encoded
     * @param suiteId - The number that tags every event of this suite
     * @param path - The filename to run the script under, so stack traces map back to the sources
     *
     * @remarks
     * The suite ends when its `done` event arrives through `connect`, or when `dispatchTimeout` runs out.
     * A `dispatch` that throws or rejects fails the suite with that error.
     *
     * @example
     * ```ts
     * dispatch(suite, suiteId, path) {
     *     this.socket.write(suite); // the events come back through connect
     * }
     * ```
     *
     * @since 2.0.0
     */

    dispatch(suite: Buffer, suiteId: number, path: string): Promise<void> | void;

    /**
     * Closes the connection after the run.
     *
     * @remarks
     * Optional, for an environment that holds nothing open.
     * xJet calls it even when the run fails, and ignores an error that it throws.
     *
     * @example
     * ```ts
     * disconnect() {
     *     this.socket.end(); // the run is over
     * }
     * ```
     *
     * @since 1.0.0
     */

    disconnect?(): Promise<void> | void;
}

/**
 * The resolved configuration of a run: the defaults, then the config file, then the command line.
 *
 * @remarks
 * Every value is in the form the command line gives it.
 * `files`, `coverageInclude`, and `coverageExclude` stay lists of globs,
 * while the typed paths and `filter` are regular expressions.
 * The options without a default stay absent until the config file or the command line sets them.
 *
 * @example
 * ```ts
 * const { config } = configFileProvider(resolve('xJet/config.xjet.ts'));
 * config.timeout; // 5000, unless the file or the command line sets it
 * ```
 *
 * @see ArgumentsInterface
 * @since 2.0.0
 */

export interface ConfigInterface extends Required<Pick<ArgumentsInterface, SharedOptionsType>>,
    Pick<ArgumentsInterface, 'paths' | 'filter' | 'exact' | 'outputFile' | 'seed' | 'updateSnapshot' | 'changed' | 'changedSince' | 'debug' | 'runner'> {

    /**
     * The esbuild options that bundle each spec, any key of esbuild's own.
     *
     * @remarks
     * The config file's options replace the defaults key by key.
     * The format is `cjs` unless `format` sets it, and `esm` is allowed too.
     * xJet always builds in memory, one bundle per spec, so it sets the output options itself.
     *
     * @example
     * ```ts
     * config.build; // { platform: 'node', packages: 'bundle', target: [ 'node22.12.0' ] }
     * ```
     *
     * @since 2.0.0
     */

    build: BuildOptions;

    /**
     * The coverage reporters, each by name or as `[ name, options ]`.
     *
     * @example
     * ```ts
     * config.coverageReporters; // [ 'text' ]
     * ```
     *
     * @since 2.0.0
     */

    coverageReporters: Array<CoverageReporterEntryType>;

    /**
     * The coverage minimums that fail the run, `global` for the totals, or a path or glob for its files.
     *
     * @example
     * ```ts
     * config.coverageThreshold; // { global: { lines: 80 }, 'src/parser': { branches: 90 } }
     * ```
     *
     * @since 2.0.0
     */

    coverageThreshold?: Record<string, CoverageThresholdInterface>;

    /**
     * The remote environments that run the suites, instead of the local worker threads.
     *
     * @remarks
     * Every suite runs once on every runner, and the report shows each result with its runner.
     * Coverage is collected on runners too, since the counters are plain JavaScript.
     *
     * @example
     * ```ts
     * config.testRunners; // [ TcpRunner { name: 'sandbox' } ]
     * ```
     *
     * @see TestRunnerInterface
     * @since 2.0.0
     */

    testRunners?: Array<TestRunnerInterface>;
}

/**
 * The configuration that a config file exports.
 *
 * @remarks
 * Each option takes the name of its flag, and the flag wins when both are given.
 * The options that take paths, globs, or regular expressions take them as strings,
 * which xJet compiles as it does a flag.
 * The flags that the command line parsed reach the file on the global `$argv`, those of `userArgv` included.
 *
 * @example
 * ```ts
 * export default {
 *     timeout: 10_000,
 *     userArgv: { ci: { type: 'boolean', describe: 'Run as on CI' } },
 *     reporter: $argv.ci ? 'junit' : 'default'
 * } satisfies xJetConfig;
 * ```
 *
 * @since 2.0.0
 */

export interface xJetConfig extends Partial<Omit<ConfigInterface, 'paths' | 'filter' | 'exact'>> {
    /**
     * The regular expressions that the full name of a test must match, one of them at least.
     *
     * @example
     * ```ts
     * { filter: [ '^parser', 'reads$' ] }
     * ```
     *
     * @since 2.0.0
     */

    filter?: Array<string>;

    /**
     * The exact names to run, as `parser > reads` or a JSON array of names.
     *
     * @example
     * ```ts
     * { exact: [ 'parser > reads', '["parser","writes"]' ] }
     * ```
     *
     * @since 2.0.0
     */

    exact?: Array<string>;

    /**
     * The command line options that the project adds, as yargs options keyed by their flag.
     *
     * @remarks
     * Help lists them under `user Options:`, and their values reach the file on `$argv`.
     * An option that takes the name or an alias of an xJet flag is left out.
     *
     * @example
     * ```ts
     * { userArgv: { env: { type: 'string', choices: [ 'local', 'staging' ], default: 'local' } } }
     * ```
     *
     * @since 2.0.0
     */

    userArgv?: UserExtensionType;
}
