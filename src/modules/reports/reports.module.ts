/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { UnsubscribeType } from '@remotex-labs/xobservable';
import type { RunnerEventType, SummaryInterface } from '@services/interfaces/runner-service.interface';
import type { ReporterConstructorType, ReporterInterface } from '@reports/interfaces/reports-module.interface';

/**
 * Imports
 */

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RunnerService } from '@services/runner.service';
import { Injectable, inject } from '@remotex-labs/xinject';
import { JsonReporter } from '@reports/reporters/json.reporter';
import { JunitReporter } from '@reports/reporters/junit.reporter';
import { DefaultReporter } from '@reports/reporters/default.reporter';
import { ConfigurationService } from '@services/configuration.service';

/**
 * The built-in reporters by name.
 *
 * @since 2.0.0
 */

const REPORTERS: Record<string, ReporterConstructorType> = {
    default: DefaultReporter,
    json: JsonReporter,
    junit: JunitReporter
};

/**
 * Connects the configured reporter to the events of the {@link RunnerService}.
 *
 * @remarks
 * `reporter` names a built-in reporter, `default`, `json`, or `junit`,
 * or the path of a module whose default export is a reporter class.
 * Every runner event goes to the matching optional method of the reporter,
 * and {@link ReportsModule.end} hands it the summary once the run is over.
 *
 * @example
 * ```ts
 * const reports = inject(ReportsModule);
 * await reports.load();
 * const summary = await inject(RunnerService).run(suites);
 * await reports.end(summary);
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class ReportsModule {
    /**
     * The reporter of the run, set by {@link ReportsModule.load}.
     *
     * @since 2.0.0
     */

    reporter?: ReporterInterface;

    /**
     * Stops forwarding runner events to the reporter.
     *
     * @since 2.0.0
     */

    private unsubscribe?: UnsubscribeType;

    /**
     * The configuration of the run.
     *
     * @since 2.0.0
     */

    private readonly config = inject(ConfigurationService);

    /**
     * Creates the configured reporter and subscribes it to the runner.
     *
     * @returns The reporter
     *
     * @since 2.0.0
     */

    async load(): Promise<ReporterInterface> {
        const config = this.config.getValue();
        let Reporter = REPORTERS[config.reporter];
        if (!Reporter) {
            const module = await import(pathToFileURL(resolve(config.reporter)).href);
            Reporter = <ReporterConstructorType> (module.default ?? module);
        }

        this.unsubscribe?.();
        this.reporter = new Reporter(config);
        this.unsubscribe = inject(RunnerService).subscribe(event => this.dispatch(event));

        return this.reporter;
    }

    /**
     * Hands the summary to the reporter.
     *
     * @param summary - The summary of the run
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
     * @since 2.0.0
     */

    private dispatch(event: RunnerEventType): void {
        const reporter = this.reporter;
        switch (event.kind) {
            case 'start': return reporter?.start?.(event.sources);
            case 'suiteStart': return reporter?.suiteStart?.(event.source, event.runner);
            case 'testStart': return reporter?.testStart?.(event.source, event.path, event.name, event.runner);
            case 'testEnd': return reporter?.testEnd?.(event.source, event.test, event.runner);
            case 'log': return reporter?.log?.(event.source, event.entry, event.runner);
            case 'suiteEnd': return reporter?.suiteEnd?.(event.result);
        }
    }
}
