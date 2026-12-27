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
 * The reporter that prints the run as one JSON document when it ends.
 *
 * @remarks
 * The document is the summary of the run, with every suite given a `file` relative to the working directory,
 * its errors flattened to plain text, and its log messages stripped of colors.
 * It goes to `outputFile` when the configuration sets one, and to stdout otherwise.
 * Nothing prints before the run ends, so the output is valid JSON for a tool to parse.
 *
 * @example
 * ```ts
 * const reporter = new JsonReporter(config);
 * reporter.end(summary); // '{ "tests": { "passed": 3, ... }, "suites": [ ... ] }'
 * ```
 *
 * @since 2.0.0
 */

export class JsonReporter implements ReporterInterface {
    /**
     * Creates the reporter.
     *
     * @param config - The configuration of the run, whose `outputFile` decides where the report goes
     *
     * @remarks
     * The reporter collects nothing while the run goes, since the summary holds every result it needs.
     *
     * @example
     * ```ts
     * new JsonReporter(config); // a reporter that writes to config's outputFile, or to stdout
     * ```
     *
     * @since 2.0.0
     */

    constructor(private readonly config: ConfigInterface) {}

    /**
     * Writes the report.
     *
     * @param summary - The summary of the run
     *
     * @remarks
     * The JSON is indented by two spaces.
     * A test's errors become plain strings, the same text that {@link plainError} returns.
     *
     * @example
     * ```ts
     * reporter.end(summary); // writes the document to outputFile, or prints it
     * ```
     *
     * @since 2.0.0
     */

    end(summary: SummaryInterface): void {
        const stack = !this.config.noStackTrace;
        writeReport(this.config, JSON.stringify({
            ...summary,
            suites: summary.suites.map(suite => ({
                ...suite,
                file: short(suite.source),
                errors: suite.errors.map(error => plainError(error, stack)),
                logs: suite.logs.map(log => ({ ...log, message: strip(log.message) })),
                tests: suite.tests.map(test => ({ ...test, errors: test.errors.map(error => plainError(error, stack)) }))
            }))
        }, null, 2));
    }
}
