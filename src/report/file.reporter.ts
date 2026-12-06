/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ResolvedErrorInterface } from '@host/stack';
import type { ConfigInterface } from '@config/interfaces/config.interface';
import type { ReporterInterface, SuiteResultInterface, SummaryInterface } from '@report/interfaces/reporter.interface';

/**
 * Imports
 */

import { strip } from '@remotex-labs/xansi';
import { dirname, resolve } from 'node:path';
import { short, where } from '@report/format';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * Writes a report to the output file, or to stdout when none is set.
 *
 * @param config - The configuration of the run
 * @param text - The report
 *
 * @since 2.0.0
 */

function write(config: ConfigInterface, text: string): void {
    if (!config.outputFile) {
        process.stdout.write(`${ text }\n`);

        return;
    }

    const file = resolve(config.outputFile);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
}

/**
 * Flattens an error into plain text: the name, the message, and the frames.
 *
 * @param error - The error
 * @returns The text, without colors
 *
 * @since 2.0.0
 */

function plain(error: ResolvedErrorInterface): string {
    return strip([ `${ error.name }: ${ error.message }`, ...error.frames.map(frame => `    at ${ frame.fn ? `${ frame.fn } (${ where(frame) })` : where(frame) }`) ].join('\n'));
}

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
        write(this.config, JSON.stringify({
            ...summary,
            suites: summary.suites.map(suite => ({
                ...suite,
                file: short(suite.source),
                errors: suite.errors.map(plain),
                logs: suite.logs.map(log => ({ ...log, message: strip(log.message) })),
                tests: suite.tests.map(test => ({ ...test, errors: test.errors.map(plain) }))
            }))
        }, null, 2));
    }
}

/**
 * Prints the run as JUnit XML when it ends, the format that CI services read.
 *
 * @remarks
 * One `testsuites` root holds a `testsuite` per spec file.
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
            `<testsuites${ attributes({ name: 'xJet', tests: total, failures: tests.failed, errors, skipped: tests.skipped + tests.todo, time: seconds(summary.duration) }) }>`,
            ...summary.suites.map(suite),
            '</testsuites>'
        ];

        write(this.config, xml.join('\n'));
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
        `<testsuite${ attributes({
            name: file,
            file,
            tests: result.tests.length + result.errors.length,
            failures: count('failed'),
            errors: result.errors.length,
            skipped,
            time: seconds(result.duration)
        }) }>`
    ];

    for (const test of result.tests) {
        const head = `<testcase${ attributes({
            classname: [ file, ...test.path ].join(' › '), name: test.name, file, line: test.location?.line, time: seconds(test.duration)
        }) }`;
        if (test.status === 'passed') lines.push(`${ head } />`);
        else if (test.status === 'failed') lines.push(`${ head }>${ test.errors.map(error => issue(error, 'failure')).join('') }</testcase>`);
        else lines.push(`${ head }><skipped message="${ test.status === 'todo' ? 'TODO' : 'Skipped' }" /></testcase>`);
    }

    if (result.errors.length) {
        const errors = result.errors.map(error => issue(error, 'error')).join('');
        lines.push(`<testcase${ attributes({ classname: file, name: file, file, time: '0.000' }) }>${ errors }</testcase>`);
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
    const message = escape(strip(`${ error.name }: ${ error.message }`).split('\n')[0]);

    return `<${ tag } message="${ message }" type="${ escape(error.name) }">${ escape(plain(error)) }</${ tag }>`;
}

/**
 * Formats XML attributes, escaping each value and leaving out the undefined ones.
 *
 * @param values - The attributes by name
 * @returns The attributes, each with a leading space
 *
 * @since 2.0.0
 */

function attributes(values: Record<string, string | number | undefined>): string {
    return Object.entries(values).filter(([ , value ]) => value !== undefined).map(([ name, value ]) => ` ${ name }="${ escape(String(value)) }"`).join('');
}

/**
 * Formats milliseconds as seconds with three decimals.
 *
 * @param ms - The duration
 * @returns Such as `0.012`
 *
 * @since 2.0.0
 */

function seconds(ms: number): string {
    return (ms / 1000).toFixed(3);
}

/**
 * Escapes text for an XML attribute or element, dropping the characters that XML forbids.
 *
 * @param text - The text
 * @returns The escaped text
 *
 * @since 2.0.0
 */

function escape(text: string): string {
    const entities: Record<string, string> = { '&': '&amp;', '"': '&quot;', '\'': '&apos;', '<': '&lt;', '>': '&gt;' };

     
    return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/[&"'<>]/g, char => entities[char]);
}
