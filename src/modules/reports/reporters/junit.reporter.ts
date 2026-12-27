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
import { codeFrame, plainError, seconds, short, writeReport } from '@reports/components/format.component';

/**
 * The reporter that prints the run as JUnit XML when it ends, the format that CI services read.
 *
 * @remarks
 * One `testsuites` root holds a `testsuite` for each suite result, so a remote run has one for each spec and runner.
 * The runner names the `package` of its `testsuite` and leads each `classname`, as xJet 1.x reported them.
 * Each failure carries the message, the code around the line that failed, and the stack, so GitLab shows all three.
 * A suite error, such as a build error or a failing `afterAll`, becomes a test case with an `error` element,
 * so CI shows it even though no test failed.
 * Skipped and `todo` tests both count as skipped.
 *
 * @example
 * ```ts
 * const reporter = new JunitReporter(config);
 * reporter.end(summary); // '<?xml version="1.0" encoding="UTF-8"?>' and the testsuites element
 * ```
 *
 * @since 2.0.0
 */

export class JunitReporter implements ReporterInterface {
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
     * new JunitReporter(config); // a reporter that writes to config's outputFile, or to stdout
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
     * The root counts every test and every suite error, since each suite error is a test case of its own.
     *
     * @example
     * ```ts
     * reporter.end(summary); // writes the XML to outputFile, or prints it
     * ```
     *
     * @since 2.0.0
     */

    end(summary: SummaryInterface): void {
        const { tests } = summary;
        const errors = summary.suites.reduce((sum, suite) => sum + suite.errors.length, 0);
        const total = tests.passed + tests.failed + tests.skipped + tests.todo + errors;
        const skipped = tests.skipped + tests.todo;
        const xml = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            `<testsuites${ xmlAttributes({ name: 'xJet', tests: total, failures: tests.failed, errors, skipped, time: seconds(summary.duration) }) }>`,
            ...summary.suites.map(result => suite(result, !this.config.noStackTrace)),
            '</testsuites>'
        ];

        writeReport(this.config, xml.join('\n'));
    }
}

/**
 * Converts one suite to a `testsuite` element.
 *
 * @param result - The suite result
 * @param stack - Whether the failures list their frames
 * @returns The XML
 *
 * @remarks
 * A passed test is an empty `testcase`, a failed one holds a `failure` for each error,
 * and a skipped or `todo` test holds a `skipped` element whose message says which.
 * The suite errors share one extra `testcase` named after the file.
 *
 * @since 2.0.0
 */

function suite(result: SuiteResultInterface, stack: boolean): string {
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
            classname: classname(result.runner, test.path, file),
            name: test.name,
            file,
            time: seconds(test.duration)
        }) }`;
        if (test.status === 'passed') lines.push(`${ head } />`);
        else if (test.status === 'failed') lines.push(`${ head }>${ test.errors.map(error => issue(error, 'failure', stack)).join('') }</testcase>`);
        else lines.push(`${ head }><skipped message="${ test.status === 'todo' ? 'TODO' : 'Skipped' }" /></testcase>`);
    }

    if (result.errors.length) {
        const errors = result.errors.map(error => issue(error, 'error', stack)).join('');
        lines.push(`<testcase${ xmlAttributes({ classname: classname(result.runner, [], file), name: file, file, time: '0.000' }) }>${ errors }</testcase>`);
    }

    lines.push('</testsuite>');

    return lines.join('\n');
}

/**
 * Converts an error to a `failure` or `error` element.
 *
 * @param error - The error
 * @param tag - The element name
 * @param stack - Whether the body lists the frames
 * @returns The XML
 *
 * @remarks
 * The `message` attribute holds the first line of the name and the message.
 * The body holds the whole message, the code around the first frame, and the stack, all without colors.
 *
 * @since 2.0.0
 */

function issue(error: ResolvedErrorInterface, tag: 'failure' | 'error', stack: boolean): string {
    const message = escapeXml(strip(`${ error.name }: ${ error.message }`).split('\n')[0]);

    const code = error.frames[0] ? strip(codeFrame(error.frames[0])) : '';
    const body = [ strip(error.message), code, plainError(error, stack) ].filter(Boolean).join('\n\n');

    return `<${ tag } message="${ message }" type="${ escapeXml(error.name) }">${ escapeXml(body) }</${ tag }>`;
}

/**
 * Builds the `classname` of a test case, the runner and the names of the `describe` blocks around it.
 *
 * @param runner - The remote runner, absent for a local worker
 * @param path - The names of the `describe` blocks, outermost first
 * @param file - The spec file, the `classname` of a local test outside any `describe`
 * @returns The names joined with `.`, which GitLab and Jenkins read as the package path of the test
 *
 * @remarks
 * The file is the fallback when there is neither a runner nor a `describe`,
 * as for a top-level test or the suite errors of a local run.
 * It stays out when there is a name to use, since every case already names it in `file`,
 * and a `classname` that holds a path makes GitLab split it into packages.
 *
 * @since 2.0.0
 */

function classname(runner: string | undefined, path: Array<string>, file: string): string {
    return [ runner, ...path ].filter(Boolean).join('.') || file;
}
