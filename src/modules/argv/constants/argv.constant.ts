/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Options } from 'yargs';

/**
 * Imports
 */

import { COVERAGE_REPORTERS } from '@constants/coverage.constant';
import { toJson, toNumber } from '@argv/components/coerce.component';

/**
 * Path the `--config` option falls back to.
 *
 * @remarks
 * Resolved against the working directory, so the file is picked up by name from wherever the run was started.
 * It is the default of the option itself, which is what lets the early parse report a path whether one was typed.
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
 * - and its keys name the flags that help gathers under the xJet heading.
 *
 * Only `config` carries a default, so every other flag is absent from the parse result unless it was typed.
 * That is what lets the configuration tell a flag that was left out from one that was passed as `false`.
 * The coverage flags keep Jest's names, with short aliases, and naming the reporters turns coverage on.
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
        default: ArgsConfigPath
    },
    files: {
        describe: 'Patterns that make a file a spec (glob or path)',
        type: 'string',
        array: true
    },
    suites: {
        describe: 'Spec files, folders, or globs to run',
        alias: 's',
        type: 'string',
        array: true
    },
    filter: {
        describe: 'Run tests whose full name "describe > test" matches the regular expression',
        alias: 'f',
        type: 'string',
        array: true
    },
    exact: {
        describe: 'Run the test or describe with exactly this full name, or a JSON array of names',
        alias: 'e',
        type: 'string',
        array: true
    },
    reporter: {
        describe: 'Reporter: default, json, junit, or the path of a reporter module',
        alias: 'r',
        type: 'string'
    },
    outputFile: {
        describe: 'Write the json or junit report to this file',
        alias: 'o',
        type: 'string'
    },
    logLevel: {
        describe: 'Least severe log level that is printed',
        alias: 'l',
        type: 'string',
        choices: [ 'silent', 'error', 'warn', 'info', 'debug' ],
        coerce: (level: string): string => level.toLowerCase()
    },
    timeout: {
        describe: 'Default timeout of tests and hooks, in milliseconds',
        alias: 't',
        type: 'string',
        requiresArg: true,
        coerce: toNumber('timeout')
    },
    parallel: {
        describe: 'Number of suites that run at the same time',
        alias: 'p',
        type: 'string',
        requiresArg: true,
        coerce: toNumber('parallel')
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
    verbose: {
        describe: 'List every test and keep xJet and Node.js frames in stack traces',
        alias: 'v',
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
        coerce: toNumber('seed')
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
    coverage: {
        describe: 'Collect coverage (needs @remotex-labs/xjet-coverage)',
        alias: 'collectCoverage',
        type: 'boolean'
    },
    coverageReporters: {
        describe: `Coverage reports to write, which turns coverage on: ${ COVERAGE_REPORTERS.join(', ') }`,
        alias: 'cr',
        type: 'string',
        array: true,
        requiresArg: true
    },
    coverageDirectory: {
        describe: 'Folder that receives the coverage reports',
        alias: 'cd',
        type: 'string',
        requiresArg: true
    },
    coverageAll: {
        describe: 'Also report the files that no spec imports, at 0%',
        alias: 'ca',
        type: 'boolean'
    },
    collectCoverageFrom: {
        describe: 'Globs of the files to report coverage for; a leading ! leaves files out',
        type: 'string',
        array: true
    },
    coveragePathIgnorePatterns: {
        describe: 'Regular expressions of the files to leave out of coverage',
        type: 'string',
        array: true
    },
    coverageThreshold: {
        describe: 'Coverage minimums as JSON, such as \'{"global":{"lines":80}}\'',
        type: 'string',
        requiresArg: true,
        coerce: toJson('coverageThreshold')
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
    [ 'xJet src/a.spec.ts -f "reads .*"', 'Run the matching tests of one spec' ],
    [ 'xJet -e "parser > reads %d"', 'Run one test by its exact name' ],
    [ 'xJet --coverage', 'Run with coverage and Jest\'s default reports' ],
    [ 'xJet --cr html text', 'Run with coverage, written as HTML and printed as a table' ],
    [ 'xJet --cr lcov --cd reports/coverage', 'Write lcov.info into another folder' ],
    [ 'xJet --watch', 'Rerun the affected specs when files change' ],
    [ 'xJet -r junit -o reports/junit.xml', 'Write a JUnit report for CI' ],
    [ 'xJet --config custom.xjet.ts', 'Use a custom configuration file' ]
] as const;
