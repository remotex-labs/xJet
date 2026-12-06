/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BuildOptions } from 'esbuild';

/**
 * How much of the suite output the reporter prints.
 *
 * @since 2.0.0
 */

export type LogLevelOptionType = 'silent' | 'error' | 'warn' | 'info' | 'debug';

/**
 * The coverage reporters, with the names and outputs of Jest's.
 *
 * @remarks
 * | Reporter | Output |
 * | --- | --- |
 * | `text` | the coverage table, printed |
 * | `text-summary` | the four totals, printed |
 * | `text-lcov` | the LCOV data, printed |
 * | `teamcity` | TeamCity service messages with the totals, printed |
 * | `json` | `coverage-final.json`, the Istanbul format that WebStorm and other IDEs import |
 * | `json-summary` | `coverage-summary.json` |
 * | `lcov` | `lcov.info` and an HTML report in `lcov-report/` |
 * | `lcovonly` | `lcov.info` |
 * | `html` | an HTML report, `index.html` and a page per file |
 * | `clover` | `clover.xml` |
 * | `cobertura` | `cobertura-coverage.xml`, which GitLab and Azure DevOps read |
 * | `none` | nothing |
 *
 * @since 2.0.0
 */

export type CoverageReporterType =
    | 'clover' | 'cobertura' | 'html' | 'json' | 'json-summary' | 'lcov' | 'lcovonly'
    | 'none' | 'teamcity' | 'text' | 'text-lcov' | 'text-summary';

/**
 * Options of one coverage reporter, given as `[ name, options ]`, as in Jest.
 *
 * @example
 * ```ts
 * reporters: [ [ 'text', { skipFull: true } ], [ 'json', { file: 'coverage.json' } ] ]
 * ```
 *
 * @since 2.0.0
 */

export interface CoverageReporterOptionsInterface {
    /**
     * The file name of a file reporter, inside the coverage directory, or a file for a printed reporter to write to instead.
     *
     * @since 2.0.0
     */

    file?: string;

    /**
     * The folder of an HTML report inside the coverage directory.
     *
     * @since 2.0.0
     */

    subdir?: string;

    /**
     * `text` only: leave out the files whose every metric is 100%.
     *
     * @since 2.0.0
     */

    skipFull?: boolean;

    /**
     * `text` and `html`: leave out the files that have nothing to cover.
     *
     * @since 2.0.0
     */

    skipEmpty?: boolean;

    /**
     * `text` only: the widest the table may be, the terminal width by default.
     *
     * @since 2.0.0
     */

    maxCols?: number;
}

/**
 * A coverage reporter, by name or with its options.
 *
 * @since 2.0.0
 */

export type CoverageReporterEntryType = CoverageReporterType | [ CoverageReporterType, CoverageReporterOptionsInterface ];

/**
 * The minimums of one coverage threshold.
 *
 * @remarks
 * A positive number is the lowest percentage, and a negative number the most items that may stay uncovered, as in Jest.
 *
 * @since 2.0.0
 */

export interface CoverageThresholdInterface {
    lines?: number;
    statements?: number;
    functions?: number;
    branches?: number;
}

/**
 * The coverage settings.
 *
 * @remarks
 * The same settings are accepted under Jest's names, in the config file and on the command line:
 * `collectCoverage`, `coverageDirectory`, `coverageReporters`, `collectCoverageFrom`,
 * `coveragePathIgnorePatterns`, and `coverageThreshold`.
 *
 * @since 2.0.0
 */

export interface CoverageOptionsInterface {
    /**
     * Whether to collect coverage, `--coverage` or `collectCoverage`.
     *
     * @since 2.0.0
     */

    enabled: boolean;

    /**
     * The source files to report, as globs or regular expressions relative to the project, `collectCoverageFrom` in Jest.
     *
     * @since 2.0.0
     */

    include: Array<string | RegExp>;

    /**
     * The source files to leave out, the specs and `node_modules` by default, `coveragePathIgnorePatterns` in Jest.
     *
     * @since 2.0.0
     */

    exclude: Array<string | RegExp>;

    /**
     * The reporters, `clover`, `json`, `lcov`, and `text` by default, as in Jest.
     *
     * @since 2.0.0
     */

    reporters: Array<CoverageReporterEntryType>;

    /**
     * The folder that receives the report files, `coverage` by default, `coverageDirectory` in Jest.
     *
     * @since 2.0.0
     */

    directory: string;

    /**
     * The minimums that fail the run, `coverageThreshold` in Jest.
     *
     * @remarks
     * Either one set of minimums for the whole run, or Jest's form: `global` for every file,
     * and more keys for a folder or file, whose files are checked together and leave `global`,
     * or for a glob, whose files are each checked on their own.
     *
     * @example
     * ```ts
     * thresholds: { global: { lines: 80, branches: -10 }, './src/core/': { lines: 100 }, '**\/*.service.ts': { functions: 90 } }
     * ```
     *
     * @since 2.0.0
     */

    thresholds?: CoverageThresholdInterface | Record<string, CoverageThresholdInterface>;
}

/**
 * A remote environment that runs suites for xJet, such as a sandbox server, a browser, or a device.
 *
 * @remarks
 * xJet connects every runner before the run, dispatches each suite to each runner, and disconnects them after it.
 * A dispatched suite is one self-contained script: the xJet test runtime, the bundled spec, and a call that starts it.
 * The environment runs it, ideally with `path` as its filename so stack traces map back to the sources,
 * and must define a global `dispatch(data)` that the script calls with every event, a JSON string,
 * which the runner hands back to xJet through the `connect` callback.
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
     * @since 1.0.0
     */

    name: string;

    /**
     * The id that `connect` receives, the name by default.
     *
     * @since 1.0.0
     */

    id?: string;

    /**
     * How long `connect` may take, in milliseconds, `10000` by default; `-1` waits forever.
     *
     * @since 1.0.0
     */

    connectionTimeout?: number;

    /**
     * How long one suite may take from its dispatch to its end, in milliseconds; `-1`, the default, waits forever.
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
     * @since 2.0.0
     */

    connect(onMessage: (data: string | Uint8Array) => void, runnerId: string): Promise<void> | void;

    /**
     * Sends a suite to the environment to run.
     *
     * @param suite - The script to run, UTF-8 encoded
     * @param suiteId - The id that tags every message of this suite
     * @param path - The filename to run the script under, so stack traces map back to the sources
     *
     * @since 1.0.0
     */

    dispatch(suite: Buffer, suiteId: string, path: string): Promise<void> | void;

    /**
     * Closes the connection after the run.
     *
     * @since 1.0.0
     */

    disconnect?(): Promise<void> | void;
}

/**
 * The resolved configuration of a run.
 *
 * @remarks
 * The defaults, then the config file, then the command line, each one overriding the one before.
 *
 * @since 1.0.0
 */

export interface ConfigInterface {
    /**
     * The patterns that make a file a spec, matched against the path relative to the project.
     *
     * @since 1.0.0
     */

    files: Array<string | RegExp>;

    /**
     * The files and folders to skip, `node_modules` and `.git` by default.
     *
     * @since 1.0.0
     */

    exclude: Array<string | RegExp>;

    /**
     * Spec paths, folders, or globs that narrow the run.
     *
     * @since 1.0.0
     */

    suites: Array<string>;

    /**
     * Regular expressions that a test's full name, such as `parser > reads numbers`, must match.
     *
     * @since 1.0.0
     */

    filter: Array<string>;

    /**
     * Exact test names to run, each a list of names from the outermost describe in, such as `[ 'parser', 'reads %d' ]`.
     *
     * @remarks
     * Names are compared literally, so `.each` titles and names with regex characters need no escaping.
     * A list that stops at a describe selects every test inside it.
     * A test runs when it matches any `filter` or any `exact` entry.
     *
     * @since 2.0.0
     */

    exact: Array<Array<string>>;

    /**
     * The default timeout of tests and hooks, in milliseconds.
     *
     * @since 1.0.0
     */

    timeout: number;

    /**
     * The number of suites that run at the same time, each in its own worker thread.
     *
     * @since 1.0.0
     */

    parallel: number;

    /**
     * Whether to stop the run after the first failed test.
     *
     * @since 1.0.0
     */

    bail: boolean;

    /**
     * Whether to rerun the affected suites when a file changes.
     *
     * @since 1.0.0
     */

    watch: boolean;

    /**
     * Whether to shuffle the test order inside each describe.
     *
     * @since 1.0.0
     */

    randomize: boolean;

    /**
     * The seed of the shuffle, so a failing order can be reproduced.
     *
     * @since 2.0.0
     */

    seed?: number;

    /**
     * The reporter: `default`, `json`, `junit`, or the path of a module.
     *
     * @since 1.0.0
     */

    reporter: string;

    /**
     * The file that a `json` or `junit` report is written to, instead of the terminal.
     *
     * @since 1.0.0
     */

    outputFile?: string;

    /**
     * The least severe log level that the reporter prints.
     *
     * @since 1.0.0
     */

    logLevel: LogLevelOptionType;

    /**
     * Whether stack traces keep the frames of xJet and Node.js.
     *
     * @since 1.0.0
     */

    verbose: boolean;

    /**
     * Whether to clear the calls of every mock before each test.
     *
     * @since 2.0.0
     */

    clearMocks: boolean;

    /**
     * Whether to reset every mock before each test.
     *
     * @since 2.0.0
     */

    resetMocks: boolean;

    /**
     * Whether to restore every mock and stub before each test.
     *
     * @since 2.0.0
     */

    restoreMocks: boolean;

    /**
     * The coverage settings.
     *
     * @since 2.0.0
     */

    coverage: CoverageOptionsInterface;

    /**
     * The esbuild options for the specs; any esbuild option is accepted.
     *
     * @remarks
     * xJet always sets `bundle`, `write`, `format`, and `sourcemap` itself, since the runner depends on them.
     *
     * @since 1.0.0
     */

    build: BuildOptions;

    /**
     * Remote environments to run the suites in, instead of local worker threads.
     *
     * @remarks
     * Every suite runs once on every runner, and the report shows each result with its runner.
     * Coverage is collected only for local runs.
     *
     * @since 1.0.0
     */

    testRunners?: Array<TestRunnerInterface>;
}

/**
 * The configuration that a config file exports, where every key is optional.
 *
 * @remarks
 * `coverage` also accepts a plain boolean.
 *
 * @since 1.0.0
 */

export type xJetConfig = Partial<Omit<ConfigInterface, 'coverage'>> & JestCoverageOptionsInterface & {
    coverage?: boolean | Partial<CoverageOptionsInterface>;
};

/**
 * The coverage settings under Jest's names, so a Jest configuration carries over.
 *
 * @remarks
 * Each one sets the matching key of `coverage`, and wins over it.
 * `collectCoverageFrom` entries that start with `!` leave files out, and `coveragePathIgnorePatterns`
 * are regular expressions tested against the path of each file.
 *
 * @since 2.0.0
 */

export interface JestCoverageOptionsInterface {
    collectCoverage?: boolean;
    coverageDirectory?: string;
    coverageReporters?: Array<CoverageReporterEntryType>;
    collectCoverageFrom?: Array<string>;
    coveragePathIgnorePatterns?: Array<string>;
    coverageThreshold?: Record<string, CoverageThresholdInterface>;
}
