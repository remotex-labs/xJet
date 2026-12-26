/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Argv, Options } from 'yargs';
import type { ArgumentsInterface, BaseArgumentsInterface, UserExtensionType } from '@argv/interfaces/argv-module.interface';

/**
 * Imports
 */

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { banner } from '@components/banner.component';
import { toPattern } from '@argv/components/coerce.component';
import { ArgsDefaultOptions, ArgsUsageExamples } from '@argv/constants/argv.constant';

/**
 * The command line parser of xJet, which reads the arguments in two passes, as xBuild does.
 *
 * @remarks
 * The first pass reads only `--config`, so the config file can load and declare the project's own options.
 * The second pass knows every option, xJet's and the project's, and parses strictly:
 * an unknown flag or an invalid value throws, so the CLI can exit with code `2`.
 * It holds no state, so the CLI and the config file provider each create their own.
 *
 * @example
 * ```ts
 * const argv = new ArgvModule();
 * const { config } = argv.parseConfigFile(process.argv);   // 'xJet/config.xjet.ts' unless -c names another
 * const args = argv.enhancedParse(process.argv, userArgv); // every flag, the project's own included
 * ```
 *
 * @since 2.0.0
 */

export class ArgvModule {
    /**
     * Reads only the path of the config file.
     *
     * @param argv - The arguments, `process.argv`
     * @returns The parsed arguments with `config`, the default path when none was given
     *
     * @remarks
     * Every other flag is ignored here, since only the full parse knows them,
     * and help and version are off, so this pass never prints them or exits.
     * A `--config` without a path still throws, as in the full parse.
     *
     * @example
     * ```ts
     * argv.parseConfigFile([ 'node', 'xjet', '-c', 'ci.xjet.ts' ]).config; // 'ci.xjet.ts'
     * ```
     *
     * @since 2.0.0
     */

    parseConfigFile(argv: Array<string>): BaseArgumentsInterface & { config: string } {
        return <BaseArgumentsInterface & { config: string }> yargs(hideBin(argv))
            .help(false)
            .version(false)
            .options({ config: ArgsDefaultOptions.config })
            .fail(failParse)
            .parseSync();
    }

    /**
     * Parses the full command line, with the options that the project declares.
     *
     * @param argv - The arguments, `process.argv`
     * @param userExtensions - The options that the config file declares through `userArgv`
     * @returns The parsed arguments, the project's own options included
     *
     * @throws Error - When a flag is unknown or a value is invalid, so the CLI can exit with code `2`
     *
     * @remarks
     * Help prints the xJet logo and version first, then the options under `xJet Options:` and `user Options:`,
     * the usage examples, and the link to the documentation, as xBuild prints its help.
     * A project option is left out when its name or an alias is already an xJet flag, since yargs would merge the two.
     *
     * The result holds only the full names of the flags, and each value is ready for the run.
     * Paths and globs are regular expressions, and the positional paths include the ones after `--`.
     * Naming the coverage reporters turns coverage on, and a seed turns the shuffle on.
     *
     * @example
     * ```ts
     * argv.enhancedParse([ 'node', 'xjet', 'src/parser', '--cr', 'html,text' ]);
     * // { paths: /^.../, coverage: true, coverageReporters: [ 'html', 'text' ], ... }
     * ```
     *
     * @since 2.0.0
     */

    enhancedParse(argv: Array<string>, userExtensions: UserExtensionType = {}): ArgumentsInterface {
        const user = withoutTakenNames(userExtensions);
        const parser = yargs(hideBin(argv)).locale('en');
        const showHelp = parser.showHelp;
        parser.showHelp = function (consoleFunction?: string | ((s: string) => void)): Argv<unknown> {
            process.stdout.write(banner());

            return showHelp.call(this, <(s: string) => void> consoleFunction);
        };

        parser
            .usage('Usage: xJet [paths..] [options]')
            .command('* [paths..]', 'Spec files, folders, or globs to run', command => command.positional('paths', {
                describe: 'Spec files, folders, or globs to run',
                type: 'string',
                array: true
            }))
            .parserConfiguration({ 'strip-aliased': true, 'camel-case-expansion': false })
            .options(user)
            .options(ArgsDefaultOptions)
            .group([ ...Object.keys(ArgsDefaultOptions), 'help', 'version' ], 'xJet Options:')
            .group(Object.keys(user), 'user Options:')
            .middleware(completeArgs)
            .epilogue('For more information, check the documentation https://remotex-labs.github.io/xJet/')
            .help()
            .alias('help', 'h')
            .strict()
            .version(__VERSION)
            .fail(failParse);

        for (const [ command, description ] of ArgsUsageExamples) parser.example(command, description);

        return <ArgumentsInterface> parser.parseSync();
    }
}

/**
 * Leaves out the project options that would take a name or an alias of an xJet flag.
 *
 * @param userExtensions - The options that the config file declares
 * @returns The options that keep a name and aliases of their own
 *
 * @remarks
 * yargs merges two options that share a name or an alias, so a project option named `cr`,
 * or one with the alias `c`, would change what an xJet flag reads.
 * The help and version flags count as taken too.
 *
 * @since 2.0.0
 */

function withoutTakenNames(userExtensions: UserExtensionType): UserExtensionType {
    const names = (name: string, option: Options): Array<string> => [ name, ...[ option.alias ?? [] ].flat() ];
    const taken = new Set([ 'help', 'h', 'version', ...Object.entries(ArgsDefaultOptions).flatMap(([ name, option ]) => names(name, option)) ]);

    return Object.fromEntries(Object.entries(userExtensions).filter(([ name, option ]) => names(name, option).every(key => !taken.has(key))));
}

/**
 * Completes the parsed arguments with what one flag implies for another.
 *
 * @param args - The parsed arguments, changed in place
 *
 * @remarks
 * - **Paths** - the positional paths and the ones after `--` become one regular expression,
 *   and `_` is left empty.
 * - **Coverage** - any coverage flag, such as `--coverageReporters` or `--coverageAll`,
 *   turns coverage on, unless `--no-coverage` turned it off.
 * - **Shuffle** - a seed turns the shuffle on, unless `--no-randomize` turned it off.
 *
 * @since 2.0.0
 */

function completeArgs(args: Record<string, unknown>): void {
    const paths = [ ...<Array<string>> (args.paths ?? []), ...(<Array<string | number>> args._).map(String) ];
    args._ = [];
    if (paths.length) args.paths = toPattern(paths);
    else delete args.paths;

    const coverage = [ 'coverageReporters', 'coverageDirectory', 'coverageAll', 'coverageInclude', 'coverageExclude', 'coverageThreshold' ];
    if (args.coverage === undefined && coverage.some(name => args[name] !== undefined)) args.coverage = true;
    if (args.seed !== undefined && args.randomize === undefined) args.randomize = true;
}

/**
 * Prints the banner and throws the error of a failed parse, rather than letting yargs print it and exit.
 *
 * @param message - The message of yargs, such as `Unknown argument: nope`
 * @param error - The error that a coerce function threw, if one did
 *
 * @throws Error - Always, so the CLI decides how to report it and exits with code `2`
 *
 * @remarks
 * The banner goes to stderr, ahead of the error the CLI reports, so a mistyped command still shows the xJet version.
 * A coerce error keeps its own message, which names the flag and the value that was typed.
 *
 * @since 2.0.0
 */

function failParse(message: string, error?: Error): never {
    process.stderr.write(banner());
    throw error ?? new Error(message);
}
