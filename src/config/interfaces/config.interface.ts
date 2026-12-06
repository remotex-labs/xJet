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
 * The coverage report formats.
 *
 * @since 2.0.0
 */

export type CoverageReporterType = 'text' | 'lcov' | 'json';

/**
 * The coverage settings.
 *
 * @since 2.0.0
 */

export interface CoverageOptionsInterface {
    /**
     * Whether to collect coverage.
     *
     * @since 2.0.0
     */

    enabled: boolean;

    /**
     * The source files to report, as globs relative to the project, every source by default.
     *
     * @since 2.0.0
     */

    include: Array<string | RegExp>;

    /**
     * The source files to leave out, the specs and `node_modules` by default.
     *
     * @since 2.0.0
     */

    exclude: Array<string | RegExp>;

    /**
     * The report formats, `text` by default.
     *
     * @since 2.0.0
     */

    reporters: Array<CoverageReporterType>;

    /**
     * The folder that receives the `lcov` and `json` reports, `coverage` by default.
     *
     * @since 2.0.0
     */

    directory: string;

    /**
     * The minimum line, function, and branch percentages; the run fails when coverage falls below them.
     *
     * @since 2.0.0
     */

    thresholds?: { lines?: number; functions?: number; branches?: number };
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
}

/**
 * The configuration that a config file exports, where every key is optional.
 *
 * @remarks
 * `coverage` also accepts a plain boolean.
 *
 * @since 1.0.0
 */

export type xJetConfig = Partial<Omit<ConfigInterface, 'coverage'>> & {
    coverage?: boolean | Partial<CoverageOptionsInterface>;
};
