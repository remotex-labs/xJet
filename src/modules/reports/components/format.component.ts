/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { TestStatusType } from '@interfaces/events.interface';
import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { FrameInterface, ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';
import type { LogEntryInterface, SuiteResultInterface, SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { strip, xterm } from '@remotex-labs/xansi';
import { dirname, relative, resolve } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

/**
 * Returns the mark of a test status.
 *
 * @param status - The status
 * @returns The colored mark
 *
 * @since 2.0.0
 */

export function mark(status: TestStatusType): string {
    switch (status) {
        case 'passed': return xterm.green('✓');
        case 'failed': return xterm.red('✗');
        case 'skipped': return xterm.yellow('○');
        case 'todo': return xterm.magenta('✎');
    }
}

/**
 * The colors of each log level.
 *
 * @since 2.0.0
 */

const LEVEL_STYLE = { error: xterm.red, warn: xterm.yellow, info: xterm.cyan, debug: xterm.gray } as const;

/**
 * The source lines read so far, by file.
 *
 * @since 2.0.0
 */

const sources = new Map<string, Array<string> | undefined>();

/**
 * Formats a duration for humans.
 *
 * @param ms - The duration in milliseconds
 * @returns Such as `12 ms` or `1.42 s`
 *
 * @since 2.0.0
 */

export function duration(ms: number): string {
    return ms < 1000 ? `${ Math.round(ms) } ms` : `${ (ms / 1000).toFixed(2) } s`;
}

/**
 * Formats a path relative to the working folder.
 *
 * @param file - The absolute path
 * @returns The relative path, or the path as it is when it lies outside
 *
 * @since 2.0.0
 */

export function short(file: string): string {
    const path = relative(process.cwd(), file);

    return path.startsWith('..') ? file : path;
}

/**
 * Formats a frame location, such as `src/a.spec.ts:12:5`.
 *
 * @param frame - The frame
 * @returns The location
 *
 * @since 2.0.0
 */

export function where(frame: FrameInterface): string {
    return `${ short(frame.file) }:${ frame.line }:${ frame.column }`;
}

/**
 * Formats the source lines around a frame, with the failing column marked.
 *
 * @param frame - The frame
 * @returns The snippet, or an empty string when the file cannot be read
 *
 * @since 2.0.0
 */

export function codeFrame(frame: FrameInterface): string {
    if (!sources.has(frame.file)) {
        try {
            sources.set(frame.file, readFileSync(frame.file, 'utf8').split(/\r?\n/));
        } catch {
            sources.set(frame.file, undefined);
        }
    }

    const lines = sources.get(frame.file);
    if (!lines || !lines[frame.line - 1]) return '';

    const first = Math.max(1, frame.line - 2);
    const last = Math.min(lines.length, frame.line + 2);
    const gutter = String(last).length;
    const out: Array<string> = [];

    for (let line = first; line <= last; line++) {
        const number = String(line).padStart(gutter);
        const text = lines[line - 1].replace(/\t/g, '    ');
        if (line !== frame.line) {
            out.push(xterm.gray(`   ${ number } | ${ text }`));
            continue;
        }

        out.push(`${ xterm.red('>') }  ${ number } ${ xterm.gray('|') } ${ text }`);
        out.push(`   ${ ' '.repeat(gutter) } ${ xterm.gray('|') } ${ ' '.repeat(Math.max(0, frame.column - 1)) }${ xterm.red('^') }`);
    }

    return out.join('\n');
}

/**
 * Formats an error with its message, the code around its first frame, and its frames.
 *
 * @param error - The resolved error
 * @param indent - The indentation of every line
 * @returns The formatted error
 *
 * @since 2.0.0
 */

export function formatError(error: ResolvedErrorInterface, indent = '    '): string {
    const parts = [ `${ xterm.red.bold(error.name) }: ${ error.message }` ];
    const first = error.frames.find(frame => !frame.file.includes('node_modules'));
    if (error.frames.length) {
        const code = first ? codeFrame(first) : '';
        if (code) parts.push('', code);
        parts.push('', ...error.frames.map(frame => xterm.gray(frame.fn ? `at ${ frame.fn } (${ where(frame) })` : `at ${ where(frame) }`)));
    }

    return parts.join('\n').split('\n').map(line => indent + line).join('\n');
}

/**
 * Formats a log line under its suite.
 *
 * @param entry - The log entry
 * @returns The line, with its level, the test that logged it, and its location
 *
 * @since 2.0.0
 */

export function formatLog(entry: LogEntryInterface): string {
    const head = LEVEL_STYLE[entry.level](entry.level.toUpperCase().padEnd(5));
    const scope = entry.path.length ? xterm.gray(` ${ entry.path.join(' › ') }`) : '';
    const at = entry.location ? xterm.gray(` (${ where(entry.location) })`) : '';
    const body = entry.message.split('\n').map(line => `      ${ line }`).join('\n');

    return `  ${ head }${ scope }${ at }\n${ body }`;
}

/**
 * Formats the full name of a test, such as `parser › numbers › reads 1`.
 *
 * @param test - The test
 * @returns The name
 *
 * @since 2.0.0
 */

export function fullName(test: TestResultInterface): string {
    return [ ...test.path, test.name ].join(' › ');
}

/**
 * Formats a finished suite: its header, its logs, and its failures.
 *
 * @param result - The suite result
 * @param verbose - Whether to list every test, not only the failed ones
 * @returns The block to print
 *
 * @since 2.0.0
 */

export function formatSuite(result: SuiteResultInterface, verbose: boolean): string {
    const badge = result.failed ? xterm.inverse.bold.red(' FAIL ') : xterm.inverse.bold.green(' PASS ');
    const runner = result.runner ? ` ${ xterm.cyan(`[${ result.runner }]`) }` : '';
    const lines = [ `${ badge } ${ short(result.source) }${ runner } ${ xterm.gray(`(${ duration(result.duration) })`) }` ];

    for (const entry of result.logs) lines.push(formatLog(entry));
    for (const test of result.tests) {
        if (test.status === 'failed') {
            const at = test.location ? xterm.gray(` (${ where(test.location) })`) : '';
            lines.push('', `  ${ xterm.red.bold(`● ${ fullName(test) }`) }${ at }`, '');
            for (const error of test.errors) lines.push(formatError(error), '');
        } else if (verbose) {
            lines.push(`  ${ mark(test.status) } ${ fullName(test) } ${ xterm.gray(duration(test.duration)) }`);
        }
    }

    for (const error of result.errors) lines.push(formatError(error, '  '), '');

    return lines.join('\n');
}

/**
 * Formats the summary of a run.
 *
 * @param summary - The summary
 * @returns The lines with the suite and test counts, the time, and the seed
 *
 * @since 2.0.0
 */

export function formatSummary(summary: SummaryInterface): string {
    const { tests } = summary;
    const counts = [
        tests.failed && xterm.red.bold(`${ tests.failed } failed`),
        tests.passed && xterm.green.bold(`${ tests.passed } passed`),
        tests.skipped && xterm.yellow(`${ tests.skipped } skipped`),
        tests.todo && xterm.magenta(`${ tests.todo } todo`)
    ].filter(Boolean);

    const total = tests.passed + tests.failed + tests.skipped + tests.todo;
    const suites = summary.suites.length;
    const failedSuites = summary.failedSuites ? `${ xterm.red.bold(`${ summary.failedSuites } failed`) }, ` : '';
    const lines = [
        `${ xterm.bold('Test Suites:') } ${ failedSuites }${ suites - summary.failedSuites } passed, ${ suites } total`,
        `${ xterm.bold('Tests:'.padEnd(12)) } ${ counts.length ? `${ counts.join(', ') }, ` : '' }${ total } total`,
        `${ xterm.bold('Time:'.padEnd(12)) } ${ duration(summary.duration) }`
    ];

    if (summary.seed !== undefined) lines.push(`${ xterm.bold('Seed:'.padEnd(12)) } ${ summary.seed } ${ xterm.gray(`(rerun with --seed ${ summary.seed })`) }`);
    lines.push(summary.bailed ? xterm.yellow('Stopped after the first failure (--bail).') : xterm.gray('Ran all test suites.'));

    return lines.join('\n');
}

/**
 * Writes a report to the output file, or to stdout when none is set.
 *
 * @param config - The configuration of the run
 * @param text - The report
 *
 * @since 2.0.0
 */

export function writeReport(config: ConfigInterface, text: string): void {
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

export function plainError(error: ResolvedErrorInterface): string {
    return strip([ `${ error.name }: ${ error.message }`, ...error.frames.map(frame => `    at ${ frame.fn ? `${ frame.fn } (${ where(frame) })` : where(frame) }`) ].join('\n'));
}

/**
 * Formats milliseconds as seconds with three decimals.
 *
 * @param ms - The duration
 * @returns Such as `0.012`
 *
 * @since 2.0.0
 */

export function seconds(ms: number): string {
    return (ms / 1000).toFixed(3);
}
