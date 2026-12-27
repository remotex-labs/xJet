/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Options } from 'yargs';

/**
 * Imports
 */

import { COVERAGE_REPORTERS } from '@constants/coverage.constant';
import { last, toCoverageReporters, toFilter, toInteger, toJsonObject, toNamePaths } from '@argv/components/coerce.component';

/**
 * The path that the `--config` option falls back to.
 *
 * @remarks
 * The CLI resolves it against the working directory, so the run finds the file from wherever it starts.
 * It is the default of the option itself, which lets the early parse report a path whether or not one was typed.
 *
 * @example
 * ```ts
 * ArgsConfigPath;                    // 'xJet/config.xjet.ts'
 * ArgsDefaultOptions.config.default; // 'xJet/config.xjet.ts' - the same value, reused
 * ```
 *
 * @since 2.0.0
 */

export const ArgsConfigPath = 'xJet/config.xjet.ts' as const;

/**
 * Every option xJet accepts, in the form yargs declares them.
 *
 * @remarks
 * One table serving three purposes:
 * - it declares the options for the full parse,
 * - it supplies `config` on its own to the early pass that only needs the configuration path,
 * - and its names and aliases are the flags that a project cannot declare again.
 *
 * Only `config` carries a default, so every other flag is absent from the parse result unless it was typed.
 * That is what lets the configuration tell a flag that was left out from one that was passed as `false`.
 * Every flag that takes a value requires one, and a flag typed twice keeps its last value.
 * The coerce functions turn each value into what the run uses:
 * paths and globs become a regular expression, numbers are checked, and JSON is parsed.
 *
 * @example
 * ```ts
 * ArgsDefaultOptions.filter.alias; // 'f'
 * Object.keys(ArgsDefaultOptions); // the flags listed under 'xJet Options:' in help
 * ```
 *
 * @see ArgsConfigPath
 * @since 2.0.0
 */

export const ArgsDefaultOptions: Record<string, Options> = {
    config: {
        describe: 'Path to the xJet configuration file',
        alias: 'c',
        type: 'string',
        requiresArg: true,
        default: ArgsConfigPath,
        coerce: last
    },
    files: {
        describe: 'Globs that make a file a spec, such as "**/*.spec.ts"',
        type: 'string',
        array: true,
        requiresArg: true
    },
    filter: {
        describe: 'Run tests whose full name "describe > test" matches the regular expression',
        alias: 'f',
        type: 'string',
        array: true,
        requiresArg: true,
        coerce: toFilter
    },
    exact: {
        describe: 'Run the test or describe with exactly this full name, or a JSON array of names',
        alias: 'e',
        type: 'string',
        array: true,
        requiresArg: true,
        coerce: toNamePaths
    },
    changed: {
        describe: 'Run only the specs that uncommitted changes affect, by the files that each spec bundles',
        type: 'boolean'
    },
    changedSince: {
        describe: 'Run only the specs that the changes since a git ref affect, such as main',
        type: 'string',
        requiresArg: true
    },
    reporter: {
        describe: 'Reporter: default, json, junit, teamcity, or the path of a reporter module',
        alias: 'r',
        type: 'string',
        requiresArg: true,
        coerce: last
    },
    outputFile: {
        describe: 'Write the json or junit report to this file',
        alias: 'o',
        type: 'string',
        requiresArg: true,
        coerce: last
    },
    logLevel: {
        describe: 'Least severe log level that is printed',
        alias: 'l',
        type: 'string',
        requiresArg: true,
        choices: [ 'silent', 'error', 'warn', 'info', 'debug' ],
        coerce: (level: string | Array<string>): string => last(level).toLowerCase()
    },
    timeout: {
        describe: 'Default timeout of tests and hooks, in milliseconds',
        alias: 't',
        type: 'string',
        requiresArg: true,
        coerce: (value: string | Array<string>): number => toInteger(value, 'timeout', 0)
    },
    parallel: {
        describe: 'Number of suites that run at the same time',
        alias: 'p',
        type: 'string',
        requiresArg: true,
        coerce: (value: string | Array<string>): number => toInteger(value, 'parallel', 1)
    },
    bail: {
        describe: 'Stop after the first failed suite',
        alias: 'b',
        type: 'boolean'
    },
    watch: {
        describe: 'Rerun the affected suites when files change',
        alias: 'w',
        type: 'boolean'
    },
    debug: {
        describe: 'Debug the specs: inline source maps, no timeouts, and one suite at a time',
        type: 'boolean'
    },
    runner: {
        describe: 'Run the suites only on the test runner with this name',
        type: 'string',
        requiresArg: true
    },
    verbose: {
        describe: 'List every test and keep xJet and Node.js frames in stack traces',
        alias: 'v',
        type: 'boolean'
    },
    noStackTrace: {
        describe: 'Leave the stack frames out of failures, keeping the message and the code frame',
        type: 'boolean'
    },
    randomize: {
        describe: 'Shuffle the test order inside each describe',
        type: 'boolean'
    },
    seed: {
        describe: 'Seed of the shuffle, to reproduce an order (implies --randomize)',
        type: 'string',
        requiresArg: true,
        coerce: (value: string | Array<string>): number => toInteger(value, 'seed', 0)
    },
    clearMocks: {
        describe: 'Clear the calls of every mock before each test',
        type: 'boolean'
    },
    resetMocks: {
        describe: 'Reset every mock before each test',
        type: 'boolean'
    },
    restoreMocks: {
        describe: 'Restore every mock and stub before each test',
        type: 'boolean'
    },
    updateSnapshot: {
        describe: 'Rewrite the snapshots that do not match, instead of failing',
        alias: 'u',
        type: 'boolean'
    },
    coverage: {
        describe: 'Collect coverage',
        alias: 'co',
        type: 'boolean'
    },
    coverageReporters: {
        get describe(): string {
            return `Coverage reports to write, which turns coverage on: ${ COVERAGE_REPORTERS.join(', ') }`;
        },
        alias: 'cr',
        type: 'string',
        array: true,
        requiresArg: true,
        coerce: toCoverageReporters
    },
    coverageDirectory: {
        describe: 'Folder that receives the coverage reports',
        alias: 'cd',
        type: 'string',
        requiresArg: true,
        coerce: last
    },
    coverageAll: {
        describe: 'Also report the files that no spec imports, at 0%',
        alias: 'ca',
        type: 'boolean'
    },
    coverageInclude: {
        describe: 'Globs of the files to report coverage for',
        alias: 'collectCoverageFrom',
        type: 'string',
        array: true,
        requiresArg: true
    },
    coverageExclude: {
        describe: 'Globs of the files to leave out of coverage, added to node_modules, dist, specs, and config files',
        type: 'string',
        array: true,
        requiresArg: true
    },
    coverageThreshold: {
        describe: 'Coverage minimums as JSON, such as \'{"global":{"lines":80}}\'',
        type: 'string',
        requiresArg: true,
        coerce: (value: string | Array<string>): Record<string, unknown> => toJsonObject(value, 'coverageThreshold')
    }
};

/**
 * The usage examples that help lists, as `[ command, description ]`.
 *
 * @remarks
 * Each one is a complete command, so it can be copied from the help as it is.
 *
 * @example
 * ```ts
 * ArgsUsageExamples[0]; // [ 'xJet', 'Run every spec of the project' ]
 * ```
 *
 * @since 2.0.0
 */

export const ArgsUsageExamples = [
    [ 'xJet', 'Run every spec of the project' ],
    [ 'xJet src/parser', 'Run the specs in one folder' ],
    [ 'xJet "src/**/parser*"', 'Run the specs that a glob selects' ],
    [ 'xJet src/a.spec.ts -f "reads .*"', 'Run the matching tests of one spec' ],
    [ 'xJet -e "parser > reads %d"', 'Run one test by its exact name' ],
    [ 'xJet --coverage', 'Run with coverage and print the text report' ],
    [ 'xJet --cr html text', 'Run with coverage, written as HTML and printed as a table' ],
    [ 'xJet --cr lcov --cd reports/coverage', 'Write lcov.info into another folder' ],
    [ 'xJet --watch', 'Rerun the affected specs when files change' ],
    [ 'xJet -r junit -o reports/junit.xml', 'Write a JUnit report for CI' ],
    [ 'xJet --config custom.xjet.ts', 'Use a custom configuration file' ]
] as const;
