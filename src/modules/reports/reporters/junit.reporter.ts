/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { ReporterInterface } from '@reports/interfaces/reports-module.interface';
import type { ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';
import type { SuiteResultInterface, SummaryInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { strip } from '@remotex-labs/xansi';
import { escapeXml, xmlAttributes } from '@components/xml.component';
import { plainError, seconds, short, writeReport } from '@reports/components/format.component';

/**
 * Prints the run as JUnit XML when it ends, the format that CI services read.
 *
 * @remarks
 * One `testsuites` root holds a `testsuite` per spec file, and per runner in a remote run,
 * where the runner names the `package` and leads each `classname`, as xJet 1.x reported them.
 * A suite error, such as a build error or a failing `afterAll`, becomes a test case with an `error` element,
 * so CI shows it even though no test failed.
 *
 * @since 1.0.0
 */

export class JunitReporter implements ReporterInterface {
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
        const { tests } = summary;
        const errors = summary.suites.reduce((sum, suite) => sum + suite.errors.length, 0);
        const total = tests.passed + tests.failed + tests.skipped + tests.todo + errors;
        const xml = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            `<testsuites${ xmlAttributes({ name: 'xJet', tests: total, failures: tests.failed, errors, skipped: tests.skipped + tests.todo, time: seconds(summary.duration) }) }>`,
            ...summary.suites.map(suite),
            '</testsuites>'
        ];

        writeReport(this.config, xml.join('\n'));
    }
}

/**
 * Converts one suite to a `testsuite` element.
 *
 * @param result - The suite result
 * @returns The XML
 *
 * @since 2.0.0
 */

function suite(result: SuiteResultInterface): string {
    const file = short(result.source);
    const count = (status: string): number => result.tests.filter(test => test.status === status).length;
    const skipped = count('skipped') + count('todo');
    const lines = [
        `<testsuite${ xmlAttributes({
            name: file,
            package: result.runner,
            file,
            tests: result.tests.length + result.errors.length,
            failures: count('failed'),
            errors: result.errors.length,
            skipped,
            time: seconds(result.duration)
        }) }>`
    ];

    for (const test of result.tests) {
        const head = `<testcase${ xmlAttributes({
            classname: [ result.runner, file, ...test.path ].filter(Boolean).join(' › '),
            name: test.name,
            file,
            line: test.location?.line,
            time: seconds(test.duration)
        }) }`;
        if (test.status === 'passed') lines.push(`${ head } />`);
        else if (test.status === 'failed') lines.push(`${ head }>${ test.errors.map(error => issue(error, 'failure')).join('') }</testcase>`);
        else lines.push(`${ head }><skipped message="${ test.status === 'todo' ? 'TODO' : 'Skipped' }" /></testcase>`);
    }

    if (result.errors.length) {
        const errors = result.errors.map(error => issue(error, 'error')).join('');
        lines.push(`<testcase${ xmlAttributes({ classname: file, name: file, file, time: '0.000' }) }>${ errors }</testcase>`);
    }

    lines.push('</testsuite>');

    return lines.join('\n');
}

/**
 * Converts an error to a `failure` or `error` element.
 *
 * @param error - The error
 * @param tag - The element name
 * @returns The XML
 *
 * @since 2.0.0
 */

function issue(error: ResolvedErrorInterface, tag: 'failure' | 'error'): string {
    const message = escapeXml(strip(`${ error.name }: ${ error.message }`).split('\n')[0]);

    return `<${ tag } message="${ message }" type="${ escapeXml(error.name) }">${ escapeXml(plainError(error)) }</${ tag }>`;
}
