/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface, CoverageOptionsInterface, JestCoverageOptionsInterface, xJetConfig } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { DefaultConfiguration } from '@constants/configuration.constant';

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
 * Jest's coverage options, such as `coverageDirectory` or `coverageThreshold`, set the matching `coverage` keys and win over them.
 *
 * @since 2.0.0
 */

export function resolveConfig(file: xJetConfig, cli: Partial<ConfigInterface> & JestCoverageOptionsInterface): ConfigInterface {
    const coverage = (value: xJetConfig['coverage']): Partial<ConfigInterface['coverage']> =>
        typeof value === 'boolean' ? { enabled: value } : { enabled: value ? true : undefined, ...value };

    const fileCoverage = { ...strip(coverage(file.coverage)), ...strip(fromJest(file)) };
    const cliCoverage = { ...strip(coverage(cli.coverage)), ...strip(fromJest(cli)) };

    const config: ConfigInterface = {
        ...DefaultConfiguration,
        ...file,
        ...cli,
        exclude: [ ...DefaultConfiguration.exclude, ...(file.exclude ?? []), ...(cli.exclude ?? []) ],
        build: { ...DefaultConfiguration.build, ...file.build, ...cli.build },
        coverage: { ...DefaultConfiguration.coverage, ...strip(fileCoverage), ...strip(cliCoverage) }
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
 * Converts Jest's coverage options to xJet's.
 *
 * @param source - The config file or the command line
 * @returns The `coverage` keys that the Jest options set
 *
 * @remarks
 * `collectCoverageFrom` entries become `include`, and those that start with `!` leave files out.
 * `coveragePathIgnorePatterns` are regular expressions, as in Jest.
 * Exclusions add to the default ones, so specs and `node_modules` stay out of the report.
 *
 * @example
 * ```ts
 * fromJest({ collectCoverageFrom: [ 'src/**', '!src/generated/**' ], coverageDirectory: 'reports' });
 * // { include: [ 'src/**' ], exclude: [ ...defaults, 'src/generated/**' ], directory: 'reports' }
 * ```
 *
 * @since 2.0.0
 */

export function fromJest(source: JestCoverageOptionsInterface): Partial<CoverageOptionsInterface> {
    const from = source.collectCoverageFrom ?? [];
    const include = from.filter(glob => !glob.startsWith('!'));
    const exclude = [
        ...from.filter(glob => glob.startsWith('!')).map(glob => glob.slice(1)),
        ...(source.coveragePathIgnorePatterns ?? []).map(pattern => new RegExp(pattern))
    ];

    return {
        enabled: source.collectCoverage,
        directory: source.coverageDirectory,
        reporters: source.coverageReporters,
        thresholds: source.coverageThreshold,
        include: include.length ? include : undefined,
        exclude: exclude.length ? [ ...DefaultConfiguration.coverage.exclude, ...exclude ] : undefined
    };
}
