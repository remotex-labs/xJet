/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Options } from 'yargs';
import type { COVERAGE_REPORTERS } from '@constants/coverage.constant';

/**
 * The name of a coverage reporter that xJet-coverage writes.
 *
 * @remarks
 * Taken from {@link COVERAGE_REPORTERS}, so the type and the check of `--coverageReporters` never drift apart.
 *
 * @example
 * ```ts
 * const reporter: CoverageReporterType = 'lcov';
 * ```
 *
 * @see COVERAGE_REPORTERS
 * @since 2.0.0
 */

export type CoverageReporterType = typeof COVERAGE_REPORTERS[number];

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
 * @remarks
 * The early parse of `--config` returns only these and `config`,
 * and {@link ArgumentsInterface} adds xJet's own options on top.
 *
 * @example
 * ```ts
 * const args: BaseArgumentsInterface = { _: [], $0: 'xjet' };
 * ```
 *
 * @since 2.0.0
 */

export interface BaseArgumentsInterface {
    /**
     * The positional arguments that no option took.
     *
     * @example
     * ```ts
     * args._; // [] after the full parse, which moves the positional paths into paths
     * ```
     *
     * @since 2.0.0
     */

    _: Array<string | number>;

    /**
     * The name of the script.
     *
     * @example
     * ```ts
     * args.$0; // the name of the script, such as 'xjet'
     * ```
     *
     * @since 2.0.0
     */

    $0: string;

    /**
     * Any other key, such as an alias or a flag that the project declares.
     *
     * @example
     * ```ts
     * args.env; // 'staging', from a project flag --env staging
     * ```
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
 * Only the full names appear, since the parse drops the aliases, and every value is ready to use:
 * paths and globs are regular expressions, and numbers and JSON are parsed.
 *
 * @example
 * ```ts
 * const args = new ArgvModule().enhancedParse([ 'node', 'xjet', 'src/parser', '-t', '200' ]);
 * args.timeout; // 200
 * args.bail;    // undefined, since -b was not typed
 * ```
 *
 * @since 2.0.0
 */

export interface ArgumentsInterface extends BaseArgumentsInterface {
    /**
     * The spec files, folders, and globs to run, as one regular expression.
     *
     * @remarks
     * Built from the values typed without a flag, those after `--` included, by `toPattern`.
     * It tests the path of a spec relative to the working directory.
     *
     * @example
     * ```ts
     * args.paths?.test('src/parser/a.spec.ts'); // true for xjet src/parser
     * ```
     *
     * @since 2.0.0
     */

    paths?: RegExp;

    /**
     * The path of the config file.
     *
     * @example
     * ```ts
     * args.config; // 'xJet/config.xjet.ts'
     * ```
     *
     * @since 2.0.0
     */

    config: string;

    /**
     * The globs that make a file a spec, where a leading `!` leaves files out.
     *
     * @remarks
     * They match the path of a file relative to the working directory.
     *
     * @example
     * ```ts
     * args.files; // [ 'test/**' ] for --files 'test/**'
     * ```
     *
     * @since 2.0.0
     */

    files?: Array<string>;

    /**
     * The regular expression that the full name of a test must match.
     *
     * @remarks
     * Each `--filter` value is one alternative, so a test runs when its name matches any of them.
     *
     * @example
     * ```ts
     * args.filter; // /(?:parser)|(?:lexer)/ for -f parser -f lexer
     * ```
     *
     * @since 2.0.0
     */

    filter?: RegExp;

    /**
     * The exact names to run, each a path of names with the outermost describe first.
     *
     * @remarks
     * Typed as `parser > reads` or as a JSON array of names.
     *
     * @example
     * ```ts
     * args.exact; // [ [ 'parser', 'reads 1' ] ] for -e 'parser > reads 1'
     * ```
     *
     * @since 2.0.0
     */

    exact?: Array<Array<string>>;

    /**
     * Whether to run only the specs that the uncommitted changes of the git repository affect.
     *
     * @remarks
     * A spec runs when it changed, or when a file that it bundles changed,
     * counting the staged, the unstaged, and the untracked files.
     *
     * @example
     * ```ts
     * args.changed; // true for --changed
     * ```
     *
     * @since 2.0.0
     */

    changed?: boolean;

    /**
     * The git ref to compare with, which runs only the specs that the changes since it affect.
     *
     * @remarks
     * The changes cover the commits after the ref and the uncommitted files, as {@link ArgumentsInterface.changed} counts them.
     *
     * @example
     * ```ts
     * args.changedSince; // 'main' for --changedSince main
     * ```
     *
     * @since 2.0.0
     */

    changedSince?: string;

    /**
     * The reporter: `default`, `json`, `junit`, or the path of a reporter module.
     *
     * @example
     * ```ts
     * args.reporter; // 'junit' for -r junit
     * ```
     *
     * @since 2.0.0
     */

    reporter?: string;

    /**
     * The file that receives the `json` or `junit` report.
     *
     * @example
     * ```ts
     * args.outputFile; // 'reports/junit.xml' for -o reports/junit.xml
     * ```
     *
     * @since 2.0.0
     */

    outputFile?: string;

    /**
     * The least severe log level that is printed.
     *
     * @example
     * ```ts
     * args.logLevel; // 'warn' for -l warn
     * ```
     *
     * @since 2.0.0
     */

    logLevel?: 'silent' | 'error' | 'warn' | 'info' | 'debug';

    /**
     * The default timeout of tests and hooks, in milliseconds.
     *
     * @example
     * ```ts
     * args.timeout; // 200 for -t 200
     * ```
     *
     * @since 2.0.0
     */

    timeout?: number;

    /**
     * The number of suites that run at the same time.
     *
     * @example
     * ```ts
     * args.parallel; // 4 for -p 4
     * ```
     *
     * @since 2.0.0
     */

    parallel?: number;

    /**
     * Whether to stop after the first failed suite.
     *
     * @example
     * ```ts
     * args.bail; // true for -b
     * ```
     *
     * @since 2.0.0
     */

    bail?: boolean;

    /**
     * Whether to rerun the affected suites when files change.
     *
     * @example
     * ```ts
     * args.watch; // true for -w
     * ```
     *
     * @since 2.0.0
     */

    watch?: boolean;

    /**
     * Whether to debug the specs, so a debugger can stop at breakpoints in the TypeScript sources.
     *
     * @remarks
     * Each suite carries its source map inline, tests and hooks never time out, and one suite runs at a time.
     * Without remote runners, the suites run in the main process, so a debugger attached to it reaches them,
     * and an attached inspector turns the mode on unless `--no-debug` turns it off.
     * With remote runners, it needs one of them, picked with {@link ArgumentsInterface.runner} when there are several.
     *
     * @example
     * ```ts
     * args.debug; // true for --debug
     * ```
     *
     * @since 2.0.0
     */

    debug?: boolean;

    /**
     * The name of the test runner that runs the suites, which leaves the other runners of the config out.
     *
     * @example
     * ```ts
     * args.runner; // 'sandbox' for --runner sandbox
     * ```
     *
     * @since 2.0.0
     */

    runner?: string;

    /**
     * Whether to list every test and keep xJet and Node.js frames in stack traces.
     *
     * @example
     * ```ts
     * args.verbose; // true for -v
     * ```
     *
     * @since 2.0.0
     */

    verbose?: boolean;

    /**
     * Whether to leave the stack frames out of failures, in every reporter.
     *
     * @remarks
     * The message and the code frame of the failure stay, so a failure still shows what broke and where,
     * which keeps a CI log or a JUnit report short when many tests fail.
     *
     * @example
     * ```ts
     * args.noStackTrace; // true for --noStackTrace
     * ```
     *
     * @since 2.0.0
     */

    noStackTrace?: boolean;

    /**
     * Whether to shuffle the test order inside each describe.
     *
     * @example
     * ```ts
     * args.randomize; // false for --no-randomize
     * ```
     *
     * @since 2.0.0
     */

    randomize?: boolean;

    /**
     * The seed of the shuffle.
     *
     * @remarks
     * Giving one turns `randomize` on, unless `--no-randomize` turns it off.
     *
     * @example
     * ```ts
     * args.seed; // 42 for --seed 42, which also sets randomize
     * ```
     *
     * @since 2.0.0
     */

    seed?: number;

    /**
     * Whether to clear the calls of every mock before each test.
     *
     * @example
     * ```ts
     * args.clearMocks; // true for --clearMocks
     * ```
     *
     * @since 2.0.0
     */

    clearMocks?: boolean;

    /**
     * Whether to reset every mock before each test.
     *
     * @example
     * ```ts
     * args.resetMocks; // true for --resetMocks
     * ```
     *
     * @since 2.0.0
     */

    resetMocks?: boolean;

    /**
     * Whether to restore every mock and stub before each test.
     *
     * @example
     * ```ts
     * args.restoreMocks; // true for --restoreMocks
     * ```
     *
     * @since 2.0.0
     */

    restoreMocks?: boolean;

    /**
     * Whether a snapshot that does not match is rewritten instead of failing the test.
     *
     * @remarks
     * A missing snapshot is always written, with or without it.
     *
     * @example
     * ```ts
     * args.updateSnapshot; // true for -u
     * ```
     *
     * @since 2.0.0
     */

    updateSnapshot?: boolean;

    /**
     * Whether to collect coverage, set by `--coverage` or by any other coverage flag.
     *
     * @remarks
     * `--no-coverage` still wins over the named reporters.
     *
     * @example
     * ```ts
     * args.coverage; // true for --cr text, false for --cr text --no-coverage
     * ```
     *
     * @since 2.0.0
     */

    coverage?: boolean;

    /**
     * The coverage reporters, each name checked against the ones that xJet-coverage writes.
     *
     * @example
     * ```ts
     * args.coverageReporters; // [ 'html', 'text' ] for --cr html,text
     * ```
     *
     * @since 2.0.0
     */

    coverageReporters?: Array<CoverageReporterType>;

    /**
     * The folder that receives the coverage report files.
     *
     * @example
     * ```ts
     * args.coverageDirectory; // 'reports/coverage' for --cd reports/coverage
     * ```
     *
     * @since 2.0.0
     */

    coverageDirectory?: string;

    /**
     * Whether to also report the files that no spec imports, at 0%.
     *
     * @example
     * ```ts
     * args.coverageAll; // true for --ca
     * ```
     *
     * @since 2.0.0
     */

    coverageAll?: boolean;

    /**
     * The globs of the files to report coverage for, from `--coverageInclude` or Jest's `--collectCoverageFrom`.
     *
     * @remarks
     * They match the path of a file relative to the project.
     *
     * @example
     * ```ts
     * args.coverageInclude; // [ 'src/**' ] for --coverageInclude 'src/**'
     * ```
     *
     * @since 2.0.0
     */

    coverageInclude?: Array<string>;

    /**
     * The globs of the files to leave out of coverage, on top of the ones that xJet always leaves out.
     *
     * @remarks
     * They add to the built-in excludes, `node_modules`, `dist`, `coverage`, specs, tests, and config files,
     * so a project lists only its own folders.
     *
     * @example
     * ```ts
     * args.coverageExclude; // [ 'src/generated/**' ] for --coverageExclude 'src/generated/**'
     * ```
     *
     * @since 2.0.0
     */

    coverageExclude?: Array<string>;

    /**
     * The coverage minimums, parsed from JSON.
     *
     * @example
     * ```ts
     * args.coverageThreshold; // { global: { lines: 80 } }
     * ```
     *
     * @since 2.0.0
     */

    coverageThreshold?: Record<string, unknown>;
}
