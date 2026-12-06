/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Argv } from 'yargs';
import type { ArgumentsInterface, BaseArgumentsInterface, UserExtensionType } from '@argv/interfaces/argv-module.interface';

/**
 * Imports
 */

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { Injectable } from '@remotex-labs/xinject';
import { banner } from '@components/banner.component';
import { splitCoverageReporters } from '@argv/components/coerce.component';
import { ArgsDefaultOptions, ArgsUsageExamples } from '@argv/constants/argv.constant';

/**
 * Parses the command line of xJet in two passes, as xBuild does.
 *
 * @remarks
 * The first pass reads only `--config`, so the config file can load and declare the project's own options.
 * The second pass knows every option, xJet's and the project's, and parses strictly:
 * an unknown flag or an invalid value throws, so the CLI can exit with code `2`.
 *
 * @example
 * ```ts
 * const argv = inject(ArgvModule);
 * const { config } = argv.parseConfigFile(process.argv);
 * const args = argv.enhancedParse(process.argv, file.userArgv);
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class ArgvModule {
    /**
     * Reads only the path of the config file.
     *
     * @param argv - The arguments, `process.argv`
     * @returns The parsed arguments with `config`, the default path when none was given
     *
     * @remarks
     * Every other flag is ignored here, since only the full parse knows them,
     * and help and version are off, so this pass never prints or exits.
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
     * A project option that takes the name of an xJet flag is left out, since yargs would merge the two.
     * Naming the coverage reporters turns coverage on, so `--cr html` is enough to get an HTML report,
     * and spec paths typed after the reporters still reach the run.
     *
     * @example
     * ```ts
     * argv.enhancedParse([ 'node', 'xjet', '--cr', 'html,text' ]);
     * // { coverage: true, coverageReporters: [ 'html', 'text' ], ... }
     * ```
     *
     * @since 2.0.0
     */

    enhancedParse(argv: Array<string>, userExtensions: UserExtensionType = {}): ArgumentsInterface {
        const user: UserExtensionType = {};
        for (const name in userExtensions) if (!(name in ArgsDefaultOptions)) user[name] = userExtensions[name];

        const parser = yargs(hideBin(argv)).locale('en');
        const originalShowHelp = parser.showHelp;
        parser.showHelp = function (consoleFunction?: string | ((s: string) => void)): Argv<unknown> {
            this.group(Object.keys(ArgsDefaultOptions), 'xJet Options:');
            this.group(Object.keys(user), 'user Options:');
            process.stdout.write(banner());

            return originalShowHelp.call(this, <(s: string) => void> consoleFunction);
        };

        parser
            .usage('Usage: xJet [paths..] [options]')
            .command('* [paths..]', 'Spec files, folders, or globs to run', command => command.positional('paths', {
                describe: 'Spec files, folders, or globs to run',
                type: 'string',
                array: true
            }))
            .options(user)
            .options(ArgsDefaultOptions)
            .middleware(readCoverageReporters)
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
 * Checks the named coverage reporters, gives back the paths typed after them, and turns coverage on.
 *
 * @param args - The parsed arguments, changed in place
 *
 * @remarks
 * An explicit `--no-coverage` still wins, since only a coverage switch that was left out is set.
 * The paths go after the ones typed before the flag, in the order they were typed.
 *
 * @since 2.0.0
 */

function readCoverageReporters(args: Record<string, unknown>): void {
    if (args.coverageReporters === undefined) return;

    const { reporters, paths } = splitCoverageReporters(<Array<string>> args.coverageReporters);
    args.coverageReporters = args.cr = reporters;
    if (paths.length) args.paths = [ ...<Array<string>> (args.paths ?? []), ...paths ];
    if (args.coverage === undefined) args.coverage = args.collectCoverage = true;
}

/**
 * Throws the error of a failed parse, rather than letting yargs print it and exit.
 *
 * @param message - The message of yargs, such as `Unknown argument: nope`
 * @param error - The error that a coerce function threw, if one did
 *
 * @throws Error - Always, so the CLI decides how to report it and exits with code `2`
 *
 * @remarks
 * A coerce error keeps its own message, which names the flag and the value that was typed.
 *
 * @since 2.0.0
 */

function failParse(message: string, error?: Error): never {
    throw error ?? new Error(message);
}
