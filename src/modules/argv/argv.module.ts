/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ArgumentsInterface, BaseArgumentsInterface } from '@argv/interfaces/argv-module.interface';
import type { ConfigInterface, CoverageReporterEntryType, JestCoverageOptionsInterface } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { Injectable } from '@remotex-labs/xinject';
import { banner } from '@components/banner.component';
import { ArgsDefaultOptions, ArgsUsageExamples } from '@argv/constants/argv.constant';

/**
 * Parses the command line of xJet with yargs.
 *
 * @remarks
 * Parsing runs in two passes.
 * {@link ArgvModule.parseConfigFile} reads only `--config`, so the config file can load before anything else,
 * and {@link ArgvModule.enhancedParse} is the full, strict parse with help, version, and usage examples.
 * {@link ArgvModule.toConfig} turns the result into configuration values that override the config file.
 *
 * @example
 * ```ts
 * const argv = inject(ArgvModule);
 * const { config } = argv.parseConfigFile(process.argv);
 * const values = argv.toConfig(argv.enhancedParse(process.argv));
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class ArgvModule {
    /**
     * Reads only the config file path from the command line.
     *
     * @param argv - The arguments, `process.argv` or a slice of it
     * @returns The parse result, with `config` set to the given path or the default
     *
     * @remarks
     * Help, version, and unknown flags are ignored here; the full parse deals with them.
     *
     * @example
     * ```ts
     * inject(ArgvModule).parseConfigFile([ '-c', 'custom.ts' ]).config; // 'custom.ts'
     * ```
     *
     * @since 2.0.0
     */

    parseConfigFile(argv: Array<string>): BaseArgumentsInterface & { config: string } {
        return <BaseArgumentsInterface & { config: string }> yargs(hideBin(argv))
            .help(false)
            .version(false)
            .options({ config: ArgsDefaultOptions.config })
            .parseSync();
    }

    /**
     * Parses the full command line.
     *
     * @param argv - The arguments, `process.argv`
     * @returns The parsed arguments
     *
     * @throws Error - When a flag is unknown or a value is invalid, so the CLI can exit with code `2`
     *
     * @remarks
     * `--help` prints the options under an `xJet Options:` heading with usage examples, and `--version` prints
     * the version; both end the process, as yargs does.
     * Positional arguments are paths or globs that narrow the run, and join `suites`.
     *
     * @since 2.0.0
     */

    enhancedParse(argv: Array<string>): ArgumentsInterface {
        const args = hideBin(argv);
        if (args.includes('--help') || args.includes('-h')) process.stdout.write(banner());

        const parser = yargs(args).locale('en');
        parser
            .usage('Usage: xJet [paths..] [options]')
            .command('* [paths..]', 'Spec files, folders, or globs to run', command => command.positional('paths', {
                describe: 'Spec files, folders, or globs to run',
                type: 'string',
                array: true
            }))
            .options(ArgsDefaultOptions)
            .group(Object.keys(ArgsDefaultOptions), 'xJet Options:')
            .epilogue('For more information, check the documentation https://remotex-labs.github.io/xJet/')
            .help()
            .alias('help', 'h')
            .version(__VERSION)
            .strict()
            .fail((message, error) => {
                throw error ?? new Error(message);
            });

        for (const [ command, description ] of ArgsUsageExamples) parser.example(command, description);

        return <ArgumentsInterface> parser.parseSync();
    }

    /**
     * Converts parsed arguments to configuration values.
     *
     * @param args - The parsed arguments
     * @returns The values that the command line sets, without the ones it left out
     *
     * @remarks
     * Positional paths join `suites`, `--seed` implies `--randomize`, the coverage flags keep Jest's names for `resolveConfig`,
     * and an `--exact` value that is a JSON array is a name path, while any other value is a full name split on ` > `.
     *
     * @example
     * ```ts
     * argv.toConfig(argv.enhancedParse([ 'node', 'xjet', 'src', '-e', 'a > b' ]));
     * // { suites: [ 'src' ], exact: [ [ 'a', 'b' ] ] }
     * ```
     *
     * @since 2.0.0
     */

    toConfig(args: ArgumentsInterface): Partial<ConfigInterface> & JestCoverageOptionsInterface {
        const suites = [ ...args.suites ?? [], ...args.paths ?? [] ];
        const values: Partial<ConfigInterface> & JestCoverageOptionsInterface = {
            files: args.files,
            suites: suites.length ? suites : undefined,
            filter: args.filter,
            exact: args.exact?.map(parseExact),
            reporter: args.reporter,
            outputFile: args.outputFile,
            logLevel: args.logLevel,
            timeout: args.timeout,
            parallel: args.parallel,
            seed: args.seed,
            bail: args.bail,
            watch: args.watch,
            verbose: args.verbose,
            randomize: args.randomize ?? (args.seed !== undefined ? true : undefined),
            clearMocks: args.clearMocks,
            resetMocks: args.resetMocks,
            restoreMocks: args.restoreMocks,
            coverage: <ConfigInterface['coverage']> <unknown> args.coverage,
            coverageDirectory: args.coverageDirectory,
            coverageReporters: <Array<CoverageReporterEntryType> | undefined> args.coverageReporters,
            collectCoverageFrom: args.collectCoverageFrom,
            coveragePathIgnorePatterns: args.coveragePathIgnorePatterns,
            coverageThreshold: args.coverageThreshold
        };

        return <Partial<ConfigInterface> & JestCoverageOptionsInterface> Object.fromEntries(Object.entries(values).filter(([ , value ]) => value !== undefined));
    }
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
