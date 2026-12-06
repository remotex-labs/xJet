#!/usr/bin/env node

/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ArgumentsInterface } from '@argv/interfaces/argv-module.interface';

/**
 * Imports
 */

import { xterm } from '@remotex-labs/xansi';
import { ArgvModule } from '@argv/argv.module';
import { inject } from '@remotex-labs/xinject';
import { isMainModule } from '@components/entry.component';

/**
 * Exports types
 */

export type { Options } from 'yargs';
export type { ArgumentsInterface, UserExtensionType } from '@argv/interfaces/argv-module.interface';

/**
 * Exports
 */

export { COVERAGE_REPORTERS } from '@constants/coverage.constant';

/**
 * Runs xJet from the command line.
 *
 * @param argv - The arguments, `process.argv` by default
 * @returns The parsed command line
 *
 * @throws Error - When a flag is unknown or a value is invalid, which the command reports and exits with code `2`
 *
 * @remarks
 * The command line is read in two passes, as xBuild reads it.
 * The first pass takes only `--config`, so the config file can declare the project's own options,
 * and the second parses every option strictly.
 * `--help` and `--version` print and end the process, as yargs does.
 *
 * @example
 * ```ts
 * await main([ 'node', 'xjet', '--cr', 'html' ]); // { coverage: true, coverageReporters: [ 'html' ], ... }
 * ```
 *
 * @since 2.0.0
 */

export async function main(argv: Array<string> = process.argv): Promise<ArgumentsInterface> {
    const parser = inject(ArgvModule);
    parser.parseConfigFile(argv);

    return parser.enhancedParse(argv);
}

/**
 * Reports an error that stopped the command, and sets the exit code to `2`.
 *
 * @param error - The error
 *
 * @remarks
 * Code `2` tells a run that could not start apart from one whose tests failed, which exits with `1`.
 *
 * @since 2.0.0
 */

function fail(error: Error): void {
    process.stderr.write(`${ xterm.red.bold('xJet:') } ${ error.message }\n`);
    process.exitCode = 2;
}

/**
 * Runs the command when Node.js was started with this file, the ES module form of `require.main === module`.
 *
 * @remarks
 * The same file is the library entry and the `xjet` command,
 * so importing `@remotex-labs/xjet` never parses the command line or starts a run.
 * {@link isMainModule} resolves links, since a package manager starts the command through `node_modules/.bin`.
 * An error that stops the run goes to {@link fail}, which reports it and sets the exit code to `2`.
 *
 * @see fail
 * @see isMainModule
 *
 * @since 2.0.0
 */

if (isMainModule(import.meta.url)) main().catch(fail);
