/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { UnsubscribeType } from '@remotex-labs/xobservable';
import type { CoverageReporterEntryType, CoverageReporterOptionsInterface, CoverageReporterType } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { strip } from '@remotex-labs/xansi';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { RunnerService } from '@services/runner.service';
import { htmlReport } from '@coverage/reports/html.report';
import { jsonReport } from '@coverage/reports/json.report';
import { lcovReport } from '@coverage/reports/lcov.report';
import { textReport } from '@coverage/reports/text.report';
import { Injectable, inject } from '@remotex-labs/xinject';
import { cloverReport } from '@coverage/reports/clover.report';
import { teamcityReport } from '@coverage/reports/teamcity.report';
import { coberturaReport } from '@coverage/reports/cobertura.report';
import { ConfigurationService } from '@services/configuration.service';
import { CollectorService } from '@coverage/services/collector.service';
import { jsonSummaryReport } from '@coverage/reports/json-summary.report';
import { textSummaryReport } from '@coverage/reports/text-summary.report';
import { checkThresholds } from '@coverage/components/threshold.component';

/**
 * The file that each file reporter writes by default, named as Jest names it.
 *
 * @since 2.0.0
 */

const REPORT_FILES: Partial<Record<CoverageReporterType, string>> = {
    'json': 'coverage-final.json',
    'json-summary': 'coverage-summary.json',
    'lcov': 'lcov.info',
    'lcovonly': 'lcov.info',
    'clover': 'clover.xml',
    'cobertura': 'cobertura-coverage.xml'
};

/**
 * Collects coverage from the {@link RunnerService} and writes the configured reports, as Jest does.
 *
 * @remarks
 * The reporters, their outputs, and their options follow Jest:
 *
 * | Reporter | Output |
 * | --- | --- |
 * | `text` | the coverage table, printed |
 * | `text-summary` | the four totals, printed |
 * | `text-lcov` | the LCOV data, printed |
 * | `teamcity` | TeamCity service messages, printed |
 * | `json` | `coverage-final.json`, the Istanbul format that WebStorm imports |
 * | `json-summary` | `coverage-summary.json` |
 * | `lcov` | `lcov.info`, and an HTML report in `lcov-report/` |
 * | `lcovonly` | `lcov.info` |
 * | `html` | an HTML report, `index.html` and a page per file |
 * | `clover` | `clover.xml` |
 * | `cobertura` | `cobertura-coverage.xml` |
 * | `none` | nothing |
 *
 * A reporter given as `[ name, options ]` takes `file` to rename its file, or to write a printed report to a file without colors,
 * `subdir` for the folder of an HTML report, and the table options `skipFull`, `skipEmpty`, and `maxCols`.
 *
 * @example
 * ```ts
 * const coverage = inject(CoverageModule);
 * coverage.attach();
 * await inject(RunnerService).run(suites);
 * const failures = coverage.write(text => process.stdout.write(text));
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class CoverageModule {
    /**
     * The collected coverage.
     *
     * @since 2.0.0
     */

    readonly collector = inject(CollectorService);

    /**
     * Stops collecting from the runner.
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
     * Starts collecting the coverage of every suite that the runner finishes.
     *
     * @since 2.0.0
     */

    attach(): void {
        this.unsubscribe?.();
        this.unsubscribe = inject(RunnerService).subscribe(event => {
            if (event.kind === 'coverage') this.collector.add(event.functions, event.mapper);
        });
    }

    /**
     * Writes the configured reports and checks the thresholds.
     *
     * @param print - Receives the printed reports
     * @returns A message for each threshold that is not met, empty when all are
     *
     * @remarks
     * The folder is created only when a reporter writes a file.
     *
     * @since 2.0.0
     */

    write(print: (text: string) => void): Array<string> {
        const options = this.config.getValue(config => config.coverage);
        const directory = resolve(options.directory);

        for (const entry of options.reporters) {
            const [ reporter, settings ] = normalize(entry);
            const printed = this.printed(reporter, settings);
            if (printed !== undefined) {
                if (settings.file) save(join(directory, settings.file), `${ strip(printed) }\n`);
                else print(`\n${ printed }\n`);
                continue;
            }

            if (reporter === 'html' || reporter === 'lcov') {
                htmlReport(this.collector, join(directory, settings.subdir ?? (reporter === 'lcov' ? 'lcov-report' : '')), settings);
            }

            const file = REPORT_FILES[reporter];
            if (file) save(join(directory, settings.file ?? file), this.render(reporter));
        }

        return checkThresholds(this.collector, options.thresholds);
    }

    /**
     * Renders a reporter that prints, such as `text`.
     *
     * @param reporter - The reporter
     * @param settings - Its options
     * @returns The text, or `undefined` for a reporter that writes files
     *
     * @since 2.0.0
     */

    private printed(reporter: CoverageReporterType, settings: CoverageReporterOptionsInterface): string | undefined {
        switch (reporter) {
            case 'text': return textReport(this.collector, settings);
            case 'text-summary': return textSummaryReport(this.collector);
            case 'text-lcov': return lcovReport(this.collector).trimEnd();
            case 'teamcity': return teamcityReport(this.collector);
            default: return undefined;
        }
    }

    /**
     * Renders the content of a file reporter.
     *
     * @param reporter - The reporter
     * @returns The file content
     *
     * @since 2.0.0
     */

    private render(reporter: CoverageReporterType): string {
        switch (reporter) {
            case 'json': return jsonReport(this.collector);
            case 'json-summary': return jsonSummaryReport(this.collector);
            case 'lcov':
            case 'lcovonly': return lcovReport(this.collector);
            case 'cobertura': return coberturaReport(this.collector);
            default: return cloverReport(this.collector);
        }
    }
}

/**
 * Splits a reporter entry into its name and options.
 *
 * @param entry - A name, or `[ name, options ]`
 * @returns The name and the options
 *
 * @since 2.0.0
 */

function normalize(entry: CoverageReporterEntryType): [ CoverageReporterType, CoverageReporterOptionsInterface ] {
    return Array.isArray(entry) ? [ entry[0], entry[1] ?? {} ] : [ entry, {}];
}

/**
 * Writes a report file, creating its folder.
 *
 * @param file - The file path
 * @param content - The content
 *
 * @since 2.0.0
 */

function save(file: string, content: string): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
}
