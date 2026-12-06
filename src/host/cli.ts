/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@config/interfaces/config.interface';

/**
 * Imports
 */

import { parseArgs } from 'node:util';

/**
 * The parsed command line.
 *
 * @since 2.0.0
 */

export interface CliInterface {
    /**
     * The config file given with `--config`, if any.
     *
     * @since 2.0.0
     */

    config?: string;

    /**
     * Whether `--help` was given.
     *
     * @since 2.0.0
     */

    help: boolean;

    /**
     * Whether `--version` was given.
     *
     * @since 2.0.0
     */

    version: boolean;

    /**
     * The configuration values that the flags set.
     *
     * @since 2.0.0
     */

    values: Partial<ConfigInterface>;
}

/**
 * The flags that xJet accepts.
 *
 * @since 2.0.0
 */

const options = {
    config: { type: 'string', short: 'c' },
    files: { type: 'string', multiple: true },
    suites: { type: 'string', short: 's', multiple: true },
    filter: { type: 'string', short: 'f', multiple: true },
    exact: { type: 'string', short: 'e', multiple: true },
    reporter: { type: 'string', short: 'r' },
    outputFile: { type: 'string' },
    logLevel: { type: 'string', short: 'l' },
    timeout: { type: 'string', short: 't' },
    parallel: { type: 'string', short: 'p' },
    seed: { type: 'string' },
    bail: { type: 'boolean', short: 'b' },
    watch: { type: 'boolean', short: 'w' },
    verbose: { type: 'boolean', short: 'v' },
    coverage: { type: 'boolean' },
    randomize: { type: 'boolean' },
    clearMocks: { type: 'boolean' },
    resetMocks: { type: 'boolean' },
    restoreMocks: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean' }
} as const;

/**
 * The help text that `--help` prints.
 *
 * @since 2.0.0
 */

export const helpText = `Usage: xjet [options] [paths or globs...]

Paths and globs narrow the run to those spec files or folders.

Options:
  -c, --config <file>      Config file (default: xJet/config.xjet.ts)
      --files <glob>       Patterns that make a file a spec (repeatable)
  -s, --suites <path>      Spec files, folders, or globs to run (repeatable)
  -f, --filter <regex>     Run tests whose full name "describe > test" matches (repeatable)
  -e, --exact <name>       Run the test or describe with exactly this full name, such as
                           "parser > reads %d", or a JSON array of names (repeatable)
  -r, --reporter <name>    default, json, junit, or the path of a reporter module
      --outputFile <file>  Write the json or junit report to this file
  -l, --logLevel <level>   silent, error, warn, info, or debug (default: info)
  -t, --timeout <ms>       Default timeout of tests and hooks (default: 5000)
  -p, --parallel <n>       Suites that run at the same time (default: cores - 1)
  -b, --bail               Stop after the first failed test
  -w, --watch              Rerun the affected suites when files change
  -v, --verbose            Keep xJet and Node.js frames in stack traces
      --coverage           Collect V8 coverage and report it
      --randomize          Shuffle the test order inside each describe
      --seed <n>           Seed of the shuffle, to reproduce an order
      --clearMocks         Clear the calls of every mock before each test
      --resetMocks         Reset every mock before each test
      --restoreMocks       Restore every mock and stub before each test
  -h, --help               Show this help
      --version            Show the version`;

/**
 * Parses the command line.
 *
 * @param argv - The arguments after the executable and the script
 * @returns The config file, the help and version switches, and the configuration values
 *
 * @throws TypeError - When a flag is unknown or a number flag is not a number
 *
 * @remarks
 * Positional arguments join `--suites`, so `xjet src/parser` runs the specs in that folder.
 * Every flag may be repeated where it says so, such as `-f a -f b`.
 * An `--exact` value that is a JSON array is a name path; any other value is a full name split on ` > `.
 *
 * @example
 * ```ts
 * parseCli([ 'src/a.spec.ts', '-f', 'parser' ]).values; // { suites: [ 'src/a.spec.ts' ], filter: [ 'parser' ] }
 * ```
 *
 * @since 2.0.0
 */

export function parseCli(argv: Array<string>): CliInterface {
    const { values, positionals } = parseArgs({ args: argv, options, allowPositionals: true, strict: true });
    const number = (name: string, value?: string): number | undefined => {
        if (value === undefined) return undefined;
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) throw new TypeError(`--${ name } expects a number, received "${ value }".`);

        return parsed;
    };

    const config: Partial<ConfigInterface> = {
        files: values.files,
        suites: [ ...(values.suites ?? []), ...positionals ],
        filter: values.filter,
        exact: values.exact?.map(parseExact),
        reporter: values.reporter,
        outputFile: values.outputFile,
        logLevel: <ConfigInterface['logLevel']> values.logLevel?.toLowerCase(),
        timeout: number('timeout', values.timeout),
        parallel: number('parallel', values.parallel),
        seed: number('seed', values.seed),
        bail: values.bail,
        watch: values.watch,
        verbose: values.verbose,
        randomize: values.randomize ?? (values.seed !== undefined ? true : undefined),
        clearMocks: values.clearMocks,
        resetMocks: values.resetMocks,
        restoreMocks: values.restoreMocks,
        coverage: <ConfigInterface['coverage']> <unknown> values.coverage
    };

    if (config.suites!.length === 0) delete config.suites;

    return {
        config: values.config,
        help: Boolean(values.help),
        version: Boolean(values.version),
        values: <Partial<ConfigInterface>> Object.fromEntries(Object.entries(config).filter(([ , value ]) => value !== undefined))
    };
}

/**
 * Reads an `--exact` value.
 *
 * @param value - A JSON array of names, or a full name such as `parser > reads %d`
 * @returns The name path
 *
 * @since 2.0.0
 */

function parseExact(value: string): Array<string> {
    if (value.startsWith('[')) {
        try {
            const path: unknown = JSON.parse(value);
            if (Array.isArray(path)) return path.map(String);
        } catch {
            // Not JSON, so the brackets are part of the name
        }
    }

    return value.split(' > ');
}
