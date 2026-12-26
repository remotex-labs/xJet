/**
 * Type-only imports erased during TypeScript compilation.
 */

import type * as Coverage from '@remotex-labs/xjet-coverage';
import type { RunnerService } from '@services/runner.service';
import type { UnsubscribeType } from '@remotex-labs/xobservable';
import type { CoverageService } from '@remotex-labs/xjet-coverage';
import type { ConfigInterface } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { COVERAGE_EXCLUDE } from '@constants/coverage.constant';

/**
 * The package that instruments the sources and writes the coverage reports.
 *
 * @remarks
 * It is an optional peer of xJet, installed on its own, so a run without coverage never loads it.
 *
 * @example
 * ```ts
 * COVERAGE_PACKAGE; // '@remotex-labs/xjet-coverage'
 * ```
 *
 * @since 2.0.0
 */

export const COVERAGE_PACKAGE = '@remotex-labs/xjet-coverage';

/**
 * The bridge from xJet to `@remotex-labs/xjet-coverage`, which loads only for a run with coverage.
 *
 * @remarks
 * The CLI creates one module for each run, and {@link CoverageModule.start | start} creates the coverage from zero,
 * so a watch rerun never counts a suite twice.
 * The settings are the coverage options of the configuration, named as Jest names them:
 * `coverageInclude` becomes the `include` globs of the coverage service,
 * `coverageExclude` and the `!` globs of `files`, which leave folders out of the spec search,
 * are added to {@link COVERAGE_EXCLUDE} as its `exclude` globs,
 * and `coverageReporters`, `coverageDirectory`, `coverageThreshold`, and `coverageAll` pass through.
 *
 * @example
 * ```ts
 * const coverage = new CoverageModule(config);
 * const service = await coverage.start(); // undefined when coverage is off
 * coverage.attach(runner);                // every coverage event of the run goes to the collector
 * ```
 *
 * @since 2.0.0
 */

export class CoverageModule {
    /**
     * The coverage of the current run, `undefined` when coverage is off.
     *
     * @example
     * ```ts
     * await coverage.start();
     * coverage.service; // a CoverageService when the configuration sets coverage
     * ```
     *
     * @since 2.0.0
     */

    service?: CoverageService;

    /**
     * The function that stops collecting from the runner.
     *
     * @since 2.0.0
     */

    private unsubscribe?: UnsubscribeType;

    /**
     * Creates the coverage of a run.
     *
     * @param config - The resolved configuration, whose coverage options configure the service
     *
     * @remarks
     * The constructor only keeps the configuration, so creating the module never loads the coverage package.
     *
     * @example
     * ```ts
     * const coverage = new CoverageModule(config);
     * coverage.service; // undefined
     * ```
     *
     * @since 2.0.0
     */

    constructor(private readonly config: ConfigInterface) {}

    /**
     * Starts the coverage of a run, when the configuration turns it on.
     *
     * @param name - The package to load, `@remotex-labs/xjet-coverage`
     * @returns The coverage of the run, or `undefined` when coverage is off
     *
     * @throws Error - When coverage is on and the package is not installed, with the command that installs it
     *
     * @remarks
     * The package loads only when `coverage` is on.
     * An import error of any other kind, or one about another module, is thrown as it is.
     * Each call replaces {@link CoverageModule.service}.
     *
     * @example
     * ```ts
     * await coverage.start(); // a CoverageService, or undefined when coverage is off
     * ```
     *
     * @since 2.0.0
     */

    async start(name: string = COVERAGE_PACKAGE): Promise<CoverageService | undefined> {
        const { coverage: enabled, files, coverageInclude, coverageExclude, coverageReporters, coverageDirectory, coverageThreshold, coverageAll } = this.config;
        if (!enabled) return this.service = undefined;

        let coverage: typeof Coverage;
        try {
            coverage = await import(name);
        } catch (error) {
            if ((<NodeJS.ErrnoException> error).code !== 'ERR_MODULE_NOT_FOUND' || !(<Error> error).message.includes(name)) throw error;
            throw new Error(`Coverage needs the ${ name } package. Install it next to xJet: npm install -D ${ name }`);
        }

        return this.service = new coverage.CoverageService({
            include: coverageInclude,
            exclude: [ ...COVERAGE_EXCLUDE, ...files.filter(glob => glob.startsWith('!')).map(glob => glob.slice(1)), ...coverageExclude ],
            reporters: coverageReporters,
            directory: coverageDirectory,
            thresholds: coverageThreshold,
            all: coverageAll
        });
    }

    /**
     * Starts collecting the coverage of every suite that the runner finishes.
     *
     * @param runner - The runner whose `coverage` events carry the counters
     *
     * @remarks
     * Each file of an event carries its path, positions, and counts,
     * which the collector takes keyed by path, the shape that the instrumented code keeps them in.
     * Events that arrive while coverage is off are dropped, and a second call replaces the earlier subscription.
     *
     * @example
     * ```ts
     * coverage.attach(runner); // the collector receives the counters as each suite reports them
     * ```
     *
     * @since 2.0.0
     */

    attach(runner: RunnerService): void {
        this.unsubscribe?.();
        this.unsubscribe = runner.subscribe(event => {
            if (event.kind === 'coverage') this.service?.collector.add(Object.fromEntries(event.files.map(({ path, ...counts }) => [ path, counts ])));
        });
    }
}
