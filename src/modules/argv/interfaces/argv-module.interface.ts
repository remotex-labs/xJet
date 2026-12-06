
/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Options } from 'yargs';

/**
 * The command line options that a project declares in its config file, keyed by the flag they define.
 *
 * @remarks
 * Each value is a yargs option, so a project declares its flags the way xJet declares its own.
 *
 * @example
 * ```ts
 * const extensions: UserExtensionType = { env: { type: 'string', describe: 'Target environment' } };
 * ```
 *
 * @since 2.0.0
 */

export type UserExtensionType = Record<string, Options>;

/**
 * The fields that yargs adds to every parse result.
 *
 * @since 2.0.0
 */

export interface BaseArgumentsInterface {
    /**
     * The positional arguments that no option took.
     *
     * @since 2.0.0
     */

    _: Array<string | number>;

    /**
     * The name of the script.
     *
     * @since 2.0.0
     */

    $0: string;

    /**
     * Any other key, such as an alias or a flag that the project declares.
     *
     * @since 2.0.0
     */

    [argName: string]: unknown;
}

/**
 * The parsed command line of xJet.
 *
 * @remarks
 * Every option except `config` is absent unless it was typed,
 * so the configuration can tell a flag that was left out from one that was passed as `false`.
 *
 * @since 2.0.0
 */

export interface ArgumentsInterface extends BaseArgumentsInterface {
    /**
     * The spec files, folders, or globs given without a flag, which join `suites`.
     *
     * @since 2.0.0
     */

    paths?: Array<string>;

    /**
     * The path of the config file.
     *
     * @since 2.0.0
     */

    config: string;

    /**
     * The patterns that make a file a spec.
     *
     * @since 2.0.0
     */

    files?: Array<string>;

    /**
     * The spec files, folders, or globs to run.
     *
     * @since 2.0.0
     */

    suites?: Array<string>;

    /**
     * The regular expressions that the full name of a test must match.
     *
     * @since 2.0.0
     */

    filter?: Array<string>;

    /**
     * The exact full names to run, as `parser > reads` or a JSON array of names.
     *
     * @since 2.0.0
     */

    exact?: Array<string>;

    /**
     * The reporter: `default`, `json`, `junit`, or the path of a reporter module.
     *
     * @since 2.0.0
     */

    reporter?: string;

    /**
     * The file that receives the `json` or `junit` report.
     *
     * @since 2.0.0
     */

    outputFile?: string;

    /**
     * The least severe log level that is printed.
     *
     * @since 2.0.0
     */

    logLevel?: 'silent' | 'error' | 'warn' | 'info' | 'debug';

    /**
     * The default timeout of tests and hooks, in milliseconds.
     *
     * @since 2.0.0
     */

    timeout?: number;

    /**
     * The number of suites that run at the same time.
     *
     * @since 2.0.0
     */

    parallel?: number;

    /**
     * Whether to stop after the first failed suite.
     *
     * @since 2.0.0
     */

    bail?: boolean;

    /**
     * Whether to rerun the affected suites when files change.
     *
     * @since 2.0.0
     */

    watch?: boolean;

    /**
     * Whether to list every test and keep xJet and Node.js frames in stack traces.
     *
     * @since 2.0.0
     */

    verbose?: boolean;

    /**
     * Whether to shuffle the test order inside each describe.
     *
     * @since 2.0.0
     */

    randomize?: boolean;

    /**
     * The seed of the shuffle, which turns `randomize` on.
     *
     * @since 2.0.0
     */

    seed?: number;

    /**
     * Whether to clear the calls of every mock before each test.
     *
     * @since 2.0.0
     */

    clearMocks?: boolean;

    /**
     * Whether to reset every mock before each test.
     *
     * @since 2.0.0
     */

    resetMocks?: boolean;

    /**
     * Whether to restore every mock and stub before each test.
     *
     * @since 2.0.0
     */

    restoreMocks?: boolean;

    /**
     * Whether to collect coverage, set by `--coverage` or by naming the coverage reporters.
     *
     * @since 2.0.0
     */

    coverage?: boolean;

    /**
     * The coverage reporters, each name checked against the ones that xJet-coverage writes.
     *
     * @since 2.0.0
     */

    coverageReporters?: Array<string>;

    /**
     * The folder that receives the coverage report files.
     *
     * @since 2.0.0
     */

    coverageDirectory?: string;

    /**
     * Whether to also report the files that no spec imports, at 0%.
     *
     * @since 2.0.0
     */

    coverageAll?: boolean;

    /**
     * The globs of the files to report coverage for, where a leading `!` leaves files out.
     *
     * @since 2.0.0
     */

    collectCoverageFrom?: Array<string>;

    /**
     * The regular expressions of the files to leave out of coverage.
     *
     * @since 2.0.0
     */

    coveragePathIgnorePatterns?: Array<string>;

    /**
     * The coverage minimums, parsed from JSON.
     *
     * @since 2.0.0
     */

    coverageThreshold?: Record<string, unknown>;
}
