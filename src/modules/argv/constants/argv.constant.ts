/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Options } from 'yargs';

/**
 * Path the `--config` option falls back to.
 *
 * @remarks
 * Resolved against the working directory, so the file is picked up by name from wherever the run was started.
 * It is the default of the option itself, which is what lets the early parse pass report a path whether one was typed.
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
 * Builds a coerce function that turns a flag value into a number, or rejects it.
 *
 * @param name - The flag name, for the message
 * @returns The coerce function for yargs
 *
 * @remarks
 * The flags that take a number are declared as strings and coerced here, so a value that is not a number
 * fails the parse with the value that was typed, instead of reaching the run as `NaN`.
 *
 * @example
 * ```ts
 * toNumber('timeout')('200');  // 200
 * toNumber('timeout')('soon'); // throws: --timeout expects a number, received "soon".
 * ```
 *
 * @since 2.0.0
 */

export function toNumber(name: string): (value: string) => number {
    return (value: string): number => {
        const parsed = Number(value);
        if (value === '' || !Number.isFinite(parsed)) throw new Error(`--${ name } expects a number, received "${ value }".`);

        return parsed;
    };
}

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
 * `reporter` names a built-in reporter or a module path, so it is not restricted to choices;
 * `logLevel` is, so an unknown level fails during parsing rather than reaching the run.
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
        type: 'string'
    },
    logLevel: {
        describe: 'Least severe log level that is printed',
        alias: 'l',
        type: 'string',
        choices: [ 'silent', 'error', 'warn', 'info', 'debug' ] as const,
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
    coverage: {
        describe: 'Collect V8 coverage and write the coverage reports',
        alias: 'collectCoverage',
        type: 'boolean'
    },
    coverageDirectory: {
        describe: 'Folder that receives the coverage report files',
        type: 'string'
    },
    coverageReporters: {
        describe: 'Coverage reporters, as in Jest',
        type: 'string',
        array: true,
        choices: [ 'text', 'text-summary', 'text-lcov', 'teamcity', 'json', 'json-summary', 'lcov', 'lcovonly', 'html', 'clover', 'cobertura', 'none' ] as const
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
        coerce: (value: string): unknown => {
            try {
                return JSON.parse(value);
            } catch {
                throw new Error(`--coverageThreshold expects JSON, received "${ value }".`);
            }
        }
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
    }
};

/**
 * The examples that help prints, as pairs of a command and what it does.
 *
 * @since 2.0.0
 */

export const ArgsUsageExamples = [
    [ 'xJet', 'Run every spec of the project' ],
    [ 'xJet src/parser', 'Run the specs in one folder' ],
    [ 'xJet src/a.spec.ts -f "reads .*"', 'Run the matching tests of one spec' ],
    [ 'xJet -e "parser > reads %d"', 'Run one test by its exact name' ],
    [ 'xJet --coverage', 'Run with coverage, written to coverage/' ],
    [ 'xJet --coverage --coverageReporters text-summary cobertura', 'Pick the coverage reports, as in Jest' ],
    [ 'xJet --watch', 'Rerun the affected specs when files change' ],
    [ 'xJet --reporter junit --outputFile reports/junit.xml', 'Write a JUnit report for CI' ],
    [ 'xJet --config custom.xjet.ts', 'Use a custom configuration file' ]
] as const;
