/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';
import type { FrameInterface, ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';
import type { LogEntryInterface, SuiteResultInterface, TestStatusType } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { dirname, relative, resolve } from 'path';
import { strip, xterm } from '@remotex-labs/xansi';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { formatErrorCode } from '@remotex-labs/xmap/formatter.component';
import { highlightCode } from '@remotex-labs/xmap/highlighter.component';

/**
 * Returns the mark of a test status.
 *
 * @param status - The status
 * @returns The colored mark
 *
 * @remarks
 * Each status has its own symbol and color, so a verbose list reads at a glance even without colors.
 *
 * @example
 * ```ts
 * mark('passed'); // a green '✓'
 * mark('todo');   // a magenta '✎'
 * ```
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
 * The source lines read so far, by file, created on first use.
 *
 * @remarks
 * A file that cannot be read keeps `undefined`, so it is not read again.
 *
 * @since 2.0.0
 */

let sources: Map<string, Array<string> | undefined> | undefined;

/**
 * Formats a duration for humans.
 *
 * @param ms - The duration in milliseconds
 * @returns Such as `12 ms` or `1.42 s`
 *
 * @remarks
 * Below one second the milliseconds are rounded, and from one second on it shows seconds with two decimals.
 *
 * @example
 * ```ts
 * duration(12.4); // '12 ms'
 * duration(1420); // '1.42 s'
 * ```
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
 * @remarks
 * A path outside the working folder stays absolute rather than turning into a chain of `..` segments.
 *
 * @example
 * ```ts
 * short(`${ process.cwd() }/src/a.spec.ts`); // 'src/a.spec.ts'
 * short('/tmp/a.spec.ts');                   // '/tmp/a.spec.ts'
 * ```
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
 * @remarks
 * The file goes through {@link short}, so a frame inside the project shows a relative path.
 *
 * @example
 * ```ts
 * where({ file: `${ process.cwd() }/src/a.spec.ts`, line: 12, column: 5 }); // 'src/a.spec.ts:12:5'
 * ```
 *
 * @since 2.0.0
 */

export function where(frame: FrameInterface): string {
    return `${ short(frame.file) }:${ frame.line }:${ frame.column }`;
}

/**
 * Formats the source lines around a frame, syntax highlighted, with the failing line and column marked.
 *
 * @param frame - The frame
 * @returns The snippet, or an empty string when the file cannot be read or has no such line
 *
 * @remarks
 * The snippet holds up to two lines on each side of the failing one, with tabs widened to four spaces.
 * The highlighting and the gutter come from xMap, the same frame xBuild prints for its errors.
 * Each file is read once and kept for the rest of the process.
 *
 * @example
 * ```ts
 * codeFrame({ file: '/project/src/a.spec.ts', line: 12, column: 5 }); // lines 10 to 14, with line 12 marked
 * ```
 *
 * @since 2.0.0
 */

export function codeFrame(frame: FrameInterface): string {
    sources ??= new Map();
    if (!sources.has(frame.file)) {
        try {
            sources.set(frame.file, readFileSync(frame.file, 'utf8').replace(/\t/g, '    ').split(/\r?\n/));
        } catch {
            sources.set(frame.file, undefined);
        }
    }

    const lines = sources.get(frame.file);
    if (!lines || !lines[frame.line - 1]) return '';

    const startLine = Math.max(1, frame.line - 2);
    const code = highlightCode(lines.slice(startLine - 1, frame.line + 2).join('\n'));

    return formatErrorCode({ code, line: frame.line, column: frame.column, startLine }, { color: xterm.red });
}

/**
 * Formats an error with its message, the code around its first frame, and its frames.
 *
 * @param error - The resolved error
 * @param indent - The indentation of every line
 * @param stack - Whether to list the frames, which `noStackTrace` turns off
 * @returns The formatted error
 *
 * @remarks
 * The code comes from the first frame outside `node_modules`,
 * and it is left out when there is no such frame or its file cannot be read.
 * Every frame is listed under it in gray, with its function name when it has one.
 * Each cause follows as a `Caused by:` line with its own frames.
 *
 * @example
 * ```ts
 * formatError(error); // '    Error: boom', the code around the line, and '    at run (src/a.spec.ts:12:5)'
 * ```
 *
 * @since 2.0.0
 */

export function formatError(error: ResolvedErrorInterface, indent = '    ', stack = true): string {
    const parts = [ `${ xterm.red.bold(error.name) }: ${ error.message }` ];
    const first = error.frames.find(frame => !frame.file.includes('node_modules'));
    if (error.frames.length) {
        const code = first ? codeFrame(first) : '';
        if (code) parts.push('', code);
        if (stack) parts.push('', ...error.frames.map(frame => xterm.gray(frame.fn ? `at ${ frame.fn } (${ where(frame) })` : `at ${ where(frame) }`)));
    }

    for (const cause of error.causes ?? []) {
        parts.push('', `${ xterm.gray('Caused by:') } ${ xterm.red(cause.name) }: ${ cause.message }`);
        if (stack) parts.push(...cause.frames.map(frame => xterm.gray(`  at ${ frame.fn ? `${ frame.fn } (${ where(frame) })` : where(frame) }`)));
    }

    return parts.join('\n').split('\n').map(line => indent + line).join('\n');
}

/**
 * Returns the color of a log level.
 *
 * @param level - The level
 * @returns The style that paints the level's label
 *
 * @remarks
 * A function rather than a table, so importing this file reads nothing from xterm.
 *
 * @since 2.0.0
 */

function levelStyle(level: LogEntryInterface['level']): (text: string) => string {
    if (level === 'error') return xterm.red;
    if (level === 'warn') return xterm.yellow;

    return level === 'info' ? xterm.cyan : xterm.gray;
}

/**
 * Formats a log line under its suite.
 *
 * @param entry - The log entry
 * @returns The line, with its level, the test that logged it, and its location
 *
 * @remarks
 * The header carries the colored level, the `describe` path of the test, and the location.
 * The message follows on its own lines, indented under the header.
 *
 * @example
 * ```ts
 * formatLog(entry); // '  WARN  parser › reads 1 (src/a.spec.ts:8:9)' and the message under it
 * ```
 *
 * @since 2.0.0
 */

export function formatLog(entry: LogEntryInterface): string {
    const head = levelStyle(entry.level)(entry.level.toUpperCase().padEnd(5));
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
 * @remarks
 * The names of the `describe` blocks come first, outermost first, joined with ` › `.
 *
 * @example
 * ```ts
 * fullName(test); // 'parser › numbers › reads 1'
 * ```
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
 * @param stack - Whether to list the frames of each error
 * @returns The block to print
 *
 * @remarks
 * The header shows a `PASS` or `FAIL` badge, the file, the runner in a remote run, and the duration.
 * Each failed test follows with its location and errors, and the suite errors come last.
 *
 * @example
 * ```ts
 * formatSuite(result, false); // ' PASS  src/a.spec.ts (12 ms)'
 * ```
 *
 * @since 2.0.0
 */

export function formatSuite(result: SuiteResultInterface, verbose: boolean, stack = true): string {
    const badge = result.failed ? xterm.inverse.bold.red(' FAIL ') : xterm.inverse.bold.green(' PASS ');
    const runner = result.runner ? ` ${ xterm.cyan(`[${ result.runner }]`) }` : '';
    const lines = [ `${ badge } ${ short(result.source) }${ runner } ${ xterm.gray(`(${ duration(result.duration) })`) }` ];

    for (const entry of result.logs) lines.push(formatLog(entry));
    for (const test of result.tests) {
        if (test.status === 'failed') {
            lines.push('', `  ${ xterm.red.bold(`● ${ fullName(test) }`) }`);
            if (test.location) lines.push(`    ${ xterm.gray(where(test.location)) }`);
            lines.push('');
            for (const error of test.errors) lines.push(formatError(error, '    ', stack), '');
        } else if (verbose) {
            lines.push(`  ${ mark(test.status) } ${ fullName(test) } ${ xterm.gray(duration(test.duration)) }`);
        }
    }

    for (const error of result.errors) lines.push(formatError(error, '  ', stack), '');

    return lines.join('\n');
}

/**
 * Formats the summary of a run.
 *
 * @param summary - The summary
 * @param changed - Whether `--changed` or `--changedSince` narrowed the run
 * @returns The lines with the suite and test counts, the time, and the seed
 *
 * @remarks
 * A count of zero is left out of the tests line.
 * The seed line appears only in a shuffled run, with the flag that reproduces the order.
 * The last line says whether the run stopped early through `--bail`, or ran only the suites that changed files affect.
 *
 * @example
 * ```ts
 * formatSummary(summary); // 'Test Suites: 2 passed, 2 total', 'Tests: 5 passed, 5 total', and the time
 * ```
 *
 * @since 2.0.0
 */

export function formatSummary(summary: SummaryInterface, changed = false): string {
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

    const { written = 0, updated = 0, obsolete = 0, removed = 0 } = summary.snapshots ?? {};
    const snapshots = [
        written && `${ written } written`, updated && `${ updated } updated`, removed && `${ removed } removed`,
        obsolete && xterm.yellow(`${ obsolete } obsolete`) + xterm.gray(' (remove with -u)')
    ].filter(Boolean);
    if (snapshots.length) lines.push(`${ xterm.bold('Snapshots:'.padEnd(12)) } ${ snapshots.join(', ') }`);
    if (summary.seed !== undefined) lines.push(`${ xterm.bold('Seed:'.padEnd(12)) } ${ summary.seed } ${ xterm.gray(`(rerun with --seed ${ summary.seed })`) }`);
    const closing = changed ? 'Ran the test suites that the changed files affect.' : 'Ran all test suites.';
    lines.push(summary.bailed ? xterm.yellow('Stopped after the first failure (--bail).') : xterm.gray(closing));

    return lines.join('\n');
}

/**
 * Writes a report to the output file, or to stdout when none is set.
 *
 * @param config - The configuration of the run
 * @param text - The report
 *
 * @remarks
 * The output file is resolved against the working directory, and its folder is created when it is missing.
 * On stdout the report ends with a newline.
 *
 * @example
 * ```ts
 * writeReport({ ...config, outputFile: 'reports/junit.xml' }, xml); // creates reports and writes junit.xml
 * ```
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
 * Flattens an error into plain text: the name, the message, the frames, and each cause.
 *
 * @param error - The error
 * @param stack - Whether to list the frames, which `noStackTrace` turns off
 * @returns The text, without colors
 *
 * @remarks
 * The JSON and JUnit reporters use it, since a file report has no use for escape sequences or a code frame.
 *
 * @example
 * ```ts
 * plainError(error); // 'Error: boom\n    at run (src/a.spec.ts:12:5)'
 * ```
 *
 * @since 2.0.0
 */

export function plainError(error: ResolvedErrorInterface, stack = true): string {
    const lines = (label: string, { name, message, frames }: ResolvedErrorInterface): Array<string> =>
        [ `${ label }${ name }: ${ message }`, ...(stack ? frames : []).map(frame => `    at ${ frame.fn ? `${ frame.fn } (${ where(frame) })` : where(frame) }`) ];

    return strip([ ...lines('', error), ...(error.causes ?? []).flatMap(cause => lines('Caused by: ', cause)) ].join('\n'));
}

/**
 * Formats milliseconds as seconds with three decimals.
 *
 * @param ms - The duration
 * @returns Such as `0.012`
 *
 * @remarks
 * JUnit reads its `time` attributes as seconds, so the reporter formats every duration with it.
 *
 * @example
 * ```ts
 * seconds(12); // '0.012'
 * ```
 *
 * @since 2.0.0
 */

export function seconds(ms: number): string {
    return (ms / 1000).toFixed(3);
}
