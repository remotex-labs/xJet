/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ArgumentsInterface } from '@argv/interfaces/argv-module.interface';
import type { ConfigInterface, xJetConfig } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { existsSync } from 'fs';
import * as xJet from '../index';
import { buildSync } from 'esbuild';
import { createRequire } from 'module';
import { ArgvModule } from '@argv/argv.module';
import { sandboxExecute } from '@services/vm.service';
import { ArgsDefaultOptions } from '@argv/constants/argv.constant';
import { DefaultConfiguration } from '@constants/configuration.constant';

/**
 * Loads the config file, parses the command line with the options that it declares, and resolves the configuration.
 *
 * @param path - The absolute path of the config file
 * @param argv - The arguments, `process.argv`
 * @returns The configuration, with the parsed command line
 *
 * @throws Error - When the file does not compile or throws, the command line does not parse, or a value is invalid
 *
 * @remarks
 * The file runs twice, as xBuild runs its own.
 * The first run sees an empty `$argv` and its console output is dropped, since it only collects `userArgv`.
 * The command line is then parsed knowing those options, and the second run sees every flag on `$argv`.
 * A missing file reads as an empty one, so a project runs on the defaults.
 *
 * @example
 * ```ts
 * const { config, args } = configFileProvider(resolve('xJet/config.xjet.ts'));
 * config.timeout; // 5000, unless the file or the command line sets it
 * ```
 *
 * @since 2.0.0
 */

export function configFileProvider(path: string, argv: Array<string> = process.argv): { config: ConfigInterface; args: ArgumentsInterface } {
    const code = existsSync(path) ? buildSync({
        write: false,
        bundle: true,
        format: 'cjs',
        platform: 'node',
        logLevel: 'silent',
        packages: 'external',
        entryPoints: [ path ]
    }).outputFiles[0].text : '';

    const args = new ArgvModule().enhancedParse(argv, execConfigFile(code, path, {}, true).userArgv);

    return { config: resolveConfig(execConfigFile(code, path, args), args), args };
}

/**
 * Merges the defaults, the config file, and the command line, in that order.
 *
 * @param file - The configuration that the config file exports
 * @param args - The parsed command line
 * @returns The resolved configuration
 *
 * @throws Error - When a value of the file is invalid, with the message that the same flag would give,
 * when no test runner has the name of `runner`, or when `debug` has several test runners to choose from
 *
 * @remarks
 * A key of the file that is the alias of a flag, such as Jest's `collectCoverageFrom`, counts as the flag's own name.
 * The defaults and the file's values go through the coerce functions of the flags,
 * so a bad number fails as it does on the command line.
 * Only the flags that were typed override the file, and `build` merges key by key.
 * `runner` keeps only the test runner of that name.
 * `debug` needs a single test runner when there are any, and runs one suite at a time.
 *
 * @example
 * ```ts
 * resolveConfig({ timeout: 100 }, new ArgvModule().enhancedParse([ 'node', 'xjet', '-t', '200' ])).timeout; // 200
 * ```
 *
 * @since 2.0.0
 */

export function resolveConfig(file: xJetConfig, args: ArgumentsInterface): ConfigInterface {
    const config: Record<string, unknown> = {
        ...DefaultConfiguration, ...file, build: { ...DefaultConfiguration.build, ...file.build }
    };

    delete config.userArgv;
    for (const [ name, option ] of Object.entries(ArgsDefaultOptions)) {
        for (const alias of [ option.alias ?? [] ].flat()) {
            if (!(alias in config)) continue;
            config[name] = config[alias];
            delete config[alias];
        }
    }

    for (const [ key, value ] of Object.entries(config)) {
        const coerce = ArgsDefaultOptions[key]?.coerce;
        if (coerce && (typeof value === 'string' || Array.isArray(value))) config[key] = coerce(value);
    }

    for (const [ key, value ] of Object.entries(args)) {
        if (key in ArgsDefaultOptions && key !== 'config' && value !== undefined) config[key] = value;
    }

    const resolved = <ConfigInterface> { ...config, paths: args.paths };
    if (resolved.runner !== undefined) {
        resolved.testRunners = (resolved.testRunners ?? []).filter(runner => runner.name === resolved.runner);
        if (!resolved.testRunners.length) throw new Error(`No test runner is named "${ resolved.runner }".`);
    }

    if (resolved.debug && (resolved.testRunners?.length ?? 0) > 1) throw new Error('--debug runs on one test runner. Pick it with --runner <name>.');
    if (resolved.debug) resolved.parallel = 1;

    return resolved;
}

/**
 * Runs the compiled config file in a sandbox and gives back what it exports.
 *
 * @param code - The file, compiled to CommonJS
 * @param path - The path of the file, which its imports resolve from and its errors name
 * @param $argv - The parsed command line, which the file reads as a global
 * @param isolation - Whether to keep the console output of the file from reaching the host
 * @returns The default export, else the `config` export, else the whole exports object
 *
 * @remarks
 * The file runs through {@link sandboxExecute} with `module`, `exports`, `require`, and `$argv` as its globals,
 * as xBuild runs its own.
 * Its `require` of `@remotex-labs/xjet` gets the xJet that is running,
 * since the package entry is also the command, and Node.js cannot load a module from inside its own loading.
 *
 * @example
 * ```ts
 * execConfigFile('module.exports = { timeout: 100 }', '/app/config.xjet.ts'); // { timeout: 100 }
 * ```
 *
 * @see sandboxExecute
 * @since 2.0.0
 */

export function execConfigFile(code: string, path: string, $argv: object = {}, isolation = false): xJetConfig {
    const module = { exports: <Record<string, xJetConfig>> {} };
    const load = createRequire(path);
    const require = Object.assign((id: string): unknown => id === '@remotex-labs/xjet' ? xJet : load(id), load);
    sandboxExecute(code, { require, module, exports: module.exports, $argv }, { filename: path }, isolation);

    return module.exports.default ?? module.exports.config ?? module.exports;
}
