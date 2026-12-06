/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { ReporterInterface } from '@reports/interfaces/reports-module.interface';
import type { SummaryInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { strip } from '@remotex-labs/xansi';
import { plainError, short, writeReport } from '@reports/components/format.component';

/**
 * Prints the run as one JSON document when it ends.
 *
 * @since 1.0.0
 */

export class JsonReporter implements ReporterInterface {
    /**
     * Creates the reporter.
     *
     * @param config - The configuration of the run
     *
     * @since 2.0.0
     */

    constructor(private readonly config: ConfigInterface) {}

    /**
     * Writes the report.
     *
     * @param summary - The summary of the run
     *
     * @since 2.0.0
     */

    end(summary: SummaryInterface): void {
        writeReport(this.config, JSON.stringify({
            ...summary,
            suites: summary.suites.map(suite => ({
                ...suite,
                file: short(suite.source),
                errors: suite.errors.map(plainError),
                logs: suite.logs.map(log => ({ ...log, message: strip(log.message) })),
                tests: suite.tests.map(test => ({ ...test, errors: test.errors.map(plainError) }))
            }))
        }, null, 2));
    }
}
