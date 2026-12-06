/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface, xJetConfig } from '@config/interfaces/config.interface';

/**
 * Imports
 */

import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { availableParallelism } from 'node:os';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

/**
 * The configuration of a run without a config file or flags.
 *
 * @remarks
 * `parallel` leaves one core for the host process, which builds the suites and draws the report.
 *
 * @since 1.0.0
 */

export const defaults: ConfigInterface = {
    files: [ '**/*.test.ts', '**/*.spec.ts' ],
    exclude: [ /(^|\/)node_modules(\/|$)/, /(^|\/)\.git(\/|$)/ ],
    suites: [],
    filter: [],
    exact: [],
    timeout: 5000,
    parallel: Math.max(1, availableParallelism() - 1),
    bail: false,
    watch: false,
    randomize: false,
    reporter: 'default',
    logLevel: 'info',
    verbose: false,
    clearMocks: false,
    resetMocks: false,
    restoreMocks: false,
    coverage: {
        enabled: false,
        include: [ '**' ],
        exclude: [ '**/*.spec.ts', '**/*.test.ts', /(^|\/)node_modules\// ],
        reporters: [ 'text' ],
        directory: 'coverage'
    },
    build: {
        platform: 'node',
        packages: 'bundle',
        target: [ `node${ process.versions.node }` ]
    }
};

/**
 * Loads a TypeScript or JavaScript config file.
 *
 * @param file - The absolute path of the config file
 * @param cacheDir - The folder that receives the compiled config
 * @returns The default export, or an empty object when the file does not exist
 *
 * @remarks
 * The file is bundled with esbuild into an ES module inside the project's cache folder and imported from there,
 * so packages that it imports resolve from the project's `node_modules` like any other module.
 *
 * @since 2.0.0
 */

export async function loadConfigFile(file: string, cacheDir: string): Promise<xJetConfig> {
    if (!existsSync(file)) return {};

    const result = await build({
        entryPoints: [ file ],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        packages: 'external',
        logLevel: 'silent',
        sourcemap: 'inline'
    });

    mkdirSync(cacheDir, { recursive: true });
    const out = join(cacheDir, 'config.mjs');
    writeFileSync(out, result.outputFiles[0].text);
    const module = await import(`${ pathToFileURL(out).href }?t=${ Date.now() }`);

    return <xJetConfig> (module.default ?? module.config ?? {});
}

/**
 * Merges the defaults, the config file, and the command line into the configuration of the run.
 *
 * @param file - The values of the config file
 * @param cli - The values given on the command line
 * @returns The resolved configuration
 *
 * @remarks
 * Later sources override earlier ones key by key.
 * `build` and `coverage` merge one level deeper, so a config that sets `build.external` keeps the default `platform`,
 * and `coverage: true` keeps the default coverage settings.
 * `exclude` adds to the defaults instead of replacing them, so `node_modules` stays excluded.
 *
 * @since 2.0.0
 */

export function resolveConfig(file: xJetConfig, cli: Partial<ConfigInterface>): ConfigInterface {
    const coverage = (value: xJetConfig['coverage']): Partial<ConfigInterface['coverage']> =>
        typeof value === 'boolean' ? { enabled: value } : { enabled: value ? true : undefined, ...value };

    const fileCoverage = coverage(file.coverage);
    const cliCoverage = coverage(cli.coverage);

    const config: ConfigInterface = {
        ...defaults,
        ...file,
        ...cli,
        exclude: [ ...defaults.exclude, ...(file.exclude ?? []), ...(cli.exclude ?? []) ],
        build: { ...defaults.build, ...file.build, ...cli.build },
        coverage: { ...defaults.coverage, ...strip(fileCoverage), ...strip(cliCoverage) }
    };

    config.parallel = Math.max(1, Math.floor(config.parallel));
    config.logLevel = <ConfigInterface['logLevel']> String(config.logLevel).toLowerCase();
    if (config.randomize && config.seed === undefined) config.seed = Math.floor(Math.random() * 2 ** 31);

    return config;
}

/**
 * Removes the keys whose value is `undefined`, so a merge never overwrites a default with nothing.
 *
 * @param value - The object
 * @returns A copy without `undefined` values
 *
 * @since 2.0.0
 */

function strip<T extends object>(value: T): Partial<T> {
    return <Partial<T>> Object.fromEntries(Object.entries(value).filter(([ , entry ]) => entry !== undefined));
}

/**
 * Returns the default path of the config file.
 *
 * @param cwd - The project folder
 * @returns The path of `xJet/config.xjet.ts`
 *
 * @since 2.0.0
 */

export function defaultConfigPath(cwd: string): string {
    return resolve(cwd, 'xJet/config.xjet.ts');
}
