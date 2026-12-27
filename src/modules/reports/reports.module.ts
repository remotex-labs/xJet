/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { RunnerService } from '@services/runner.service';
import type { UnsubscribeType } from '@remotex-labs/xobservable';
import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { RunnerEventType, SummaryInterface } from '@services/interfaces/runner-service.interface';
import type { ReporterConstructorType, ReporterInterface } from '@reports/interfaces/reports-module.interface';

/**
 * Imports
 */

import { resolve } from 'path';
import { pathToFileURL } from 'url';
import { JsonReporter } from '@reports/reporters/json.reporter';
import { JunitReporter } from '@reports/reporters/junit.reporter';
import { DefaultReporter } from '@reports/reporters/default.reporter';
import { TeamcityReporter } from '@reports/reporters/teamcity.reporter';

/**
 * The built-in reporters, keyed by the name that `reporter` gives them.
 *
 * @since 2.0.0
 */

const REPORTERS: Record<string, ReporterConstructorType> = {
    default: DefaultReporter,
    json: JsonReporter,
    junit: JunitReporter,
    teamcity: TeamcityReporter
};

/**
 * Connects the configured reporter to the events of the {@link RunnerService}.
 *
 * @remarks
 * The `reporter` option names a built-in reporter, `default`, `json`, `junit`, or `teamcity`,
 * or the path of a module whose default export is a reporter class.
 * Every runner event goes to the matching optional method of the reporter,
 * and {@link ReportsModule.end} hands it the summary once the run is over.
 * The CLI creates one module for each run, watch reruns included.
 *
 * @example
 * ```ts
 * const runner = new RunnerService(config);
 * const reports = new ReportsModule(config);
 * await reports.load(runner);
 * await reports.end(await runner.run(specs));
 * ```
 *
 * @since 2.0.0
 */

export class ReportsModule {
    /**
     * The reporter of the run, set by {@link ReportsModule.load}.
     *
     * @example
     * ```ts
     * reports.reporter;          // undefined
     * await reports.load(runner);
     * reports.reporter;          // the DefaultReporter instance
     * ```
     *
     * @since 2.0.0
     */

    reporter?: ReporterInterface;

    /**
     * The function that stops forwarding runner events to the reporter.
     *
     * @since 2.0.0
     */

    private unsubscribe?: UnsubscribeType;

    /**
     * Creates the reports of one run.
     *
     * @param config - The resolved configuration, whose `reporter` picks the reporter
     *
     * @remarks
     * The constructor only keeps the configuration.
     * Nothing loads until {@link ReportsModule.load} runs.
     *
     * @example
     * ```ts
     * const reports = new ReportsModule(config);
     * reports.reporter; // undefined
     * ```
     *
     * @since 2.0.0
     */

    constructor(private readonly config: ConfigInterface) {}

    /**
     * Creates the configured reporter and subscribes it to the runner.
     *
     * @param runner - The runner whose events the reporter receives
     * @returns The reporter
     *
     * @remarks
     * A name outside the built-in reporters is resolved against the working directory and imported,
     * and the module's default export, or the module itself when it has none, becomes the reporter class.
     * The import rejects when that module cannot load.
     * A second call drops the previous subscription before it subscribes the new reporter.
     *
     * @example
     * ```ts
     * const reporter = await reports.load(runner); // a JunitReporter when reporter is 'junit'
     * ```
     *
     * @since 2.0.0
     */

    async load(runner: RunnerService): Promise<ReporterInterface> {
        const config = this.config;
        let Reporter = REPORTERS[config.reporter];
        if (!Reporter) {
            const module = await import(pathToFileURL(resolve(config.reporter)).href);
            Reporter = <ReporterConstructorType> (module.default ?? module);
        }

        this.unsubscribe?.();
        this.reporter = new Reporter(config);
        this.unsubscribe = runner.subscribe(event => this.dispatch(event));

        return this.reporter;
    }

    /**
     * Hands the summary to the reporter.
     *
     * @param summary - The summary of the run
     *
     * @remarks
     * The returned promise settles after the reporter's own `end`, so a report written to a file is complete by then.
     * It does nothing when no reporter loaded or the reporter has no `end` method.
     *
     * @example
     * ```ts
     * await reports.end(summary); // the reporter prints or writes its report
     * ```
     *
     * @since 2.0.0
     */

    async end(summary: SummaryInterface): Promise<void> {
        await this.reporter?.end?.(summary);
    }

    /**
     * Calls the reporter method that matches a runner event.
     *
     * @param event - The event
     *
     * @remarks
     * Each event kind maps to one reporter method, and a method that the reporter leaves out is skipped.
     * The `coverage` events have no reporter method, so they never reach the reporter.
     *
     * @since 2.0.0
     */

    private dispatch(event: RunnerEventType): void {
        const reporter = this.reporter;
        switch (event.kind) {
            case 'start': return reporter?.start?.(event.sources);
            case 'suiteStart': return reporter?.suiteStart?.(event.source, event.runner);
            case 'describeStart': return reporter?.describeStart?.(event.source, event.describe, event.runner);
            case 'describeEnd': return reporter?.describeEnd?.(event.source, event.describe, event.runner);
            case 'testStart': return reporter?.testStart?.(event.source, event.test, event.runner);
            case 'testEnd': return reporter?.testEnd?.(event.source, event.test, event.runner);
            case 'log': return reporter?.log?.(event.source, event.entry, event.runner);
            case 'suiteEnd': return reporter?.suiteEnd?.(event.result);
        }
    }
}
