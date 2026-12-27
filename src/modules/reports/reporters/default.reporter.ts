/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { ReporterInterface } from '@reports/interfaces/reports-module.interface';
import type { TestStartInterface } from '@services/interfaces/runner-service.interface';
import type { SuiteResultInterface, SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { banner } from '@components/banner.component';
import { cursor, erase, strip, width, xterm } from '@remotex-labs/xansi';
import { duration, formatSuite, formatSummary, short } from '@reports/components/format.component';

/**
 * The frames of the spinner beside a running suite.
 *
 * @since 2.0.0
 */

const SPINNER = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

/**
 * How many running suites the footer lists before it folds the rest into one line.
 *
 * @since 2.0.0
 */

const MAX_RUNNING = 6;

/**
 * The pattern of one escape sequence at the start of a string.
 *
 * @since 2.0.0
 */

const ESCAPE = /^\x1b\[[0-9;?]*[ -/]*[@-~]/;

/**
 * The state of a suite while it runs, as the footer shows it.
 *
 * @remarks
 * The reporter creates one on `suiteStart`, updates it as tests start and end, and drops it on `suiteEnd`.
 *
 * @since 2.0.0
 */

interface RunningInterface {
    /**
     * The spec file of the suite.
     *
     * @since 2.0.0
     */

    source: string;

    /**
     * The remote runner of the suite, absent for a local worker.
     *
     * @since 2.0.0
     */

    runner?: string;

    /**
     * The time that the suite started, in milliseconds since the epoch.
     *
     * @since 2.0.0
     */

    start: number;

    /**
     * The number of tests that have ended so far.
     *
     * @since 2.0.0
     */

    tests: number;

    /**
     * The number of tests that have failed so far.
     *
     * @since 2.0.0
     */

    failed: number;

    /**
     * The full name of the test that runs now.
     *
     * @since 2.0.0
     */

    current?: string;
}

/**
 * The terminal reporter, the one that `reporter` picks by default.
 *
 * @remarks
 * Each suite prints its `PASS` / `FAIL` block as soon as it finishes, as plain lines in the normal scrollback,
 * so the report reflows like any other output when the terminal is resized and stays in the shell history.
 *
 * On a TTY outside CI, a small footer under those lines shows the suites that are running, a progress bar,
 * the counts so far, and the elapsed time.
 * The footer never takes over the screen or the keyboard, so it lives alongside watch mode,
 * and it is erased before the summary prints, leaving only the report behind.
 * Every footer line is cut to the terminal width, and a resize erases the old footer by its reflowed height,
 * so no stale frame is left on screen.
 *
 * Anywhere else, such as CI or a pipe, there is no footer.
 * Colors are removed only when `NO_COLOR` is set, wherever the output goes.
 *
 * @example
 * ```ts
 * const reporter = new DefaultReporter(config);
 * reporter.start([ spec ]);  // the footer appears on a TTY
 * reporter.suiteEnd(result); // ' PASS  src/a.spec.ts (12 ms)' prints above the footer
 * reporter.end(summary);     // the footer goes, and the summary prints
 * ```
 *
 * @since 2.0.0
 */

export class DefaultReporter implements ReporterInterface {
    /**
     * Whether the run draws a live footer, which needs a TTY outside CI.
     *
     * @since 2.0.0
     */

    private readonly live: boolean;

    /**
     * Whether the output keeps its colors, which only `NO_COLOR` turns off.
     *
     * @since 2.0.0
     */

    private readonly color: boolean;

    /**
     * The running suites, keyed by the group that {@link group} returns.
     *
     * @since 2.0.0
     */

    private readonly running = new Map<string, RunningInterface>();

    /**
     * The footer lines on screen.
     *
     * @since 2.0.0
     */

    private drawn: Array<string> = [];

    /**
     * The interval that redraws the footer while the run goes.
     *
     * @since 2.0.0
     */

    private timer?: NodeJS.Timeout;

    /**
     * The number of suites in the run.
     *
     * @since 2.0.0
     */

    private total = 0;

    /**
     * The number of suites that have finished.
     *
     * @since 2.0.0
     */

    private done = 0;

    /**
     * The number of finished suites that failed.
     *
     * @since 2.0.0
     */

    private failedSuites = 0;

    /**
     * The number of tests that passed so far.
     *
     * @since 2.0.0
     */

    private passed = 0;

    /**
     * The number of tests that failed so far.
     *
     * @since 2.0.0
     */

    private failed = 0;

    /**
     * The number of tests skipped so far, `todo` tests included.
     *
     * @since 2.0.0
     */

    private skipped = 0;

    /**
     * The time that the run started, in milliseconds since the epoch.
     *
     * @since 2.0.0
     */

    private started = Date.now();

    /**
     * Creates the reporter.
     *
     * @param config - The configuration of the run, whose `verbose` lists every test
     * @param stream - The stream to write to
     *
     * @remarks
     * The footer and the colors are decided here, from the stream and the environment, once for the reporter.
     *
     * @example
     * ```ts
     * new DefaultReporter(config, process.stderr); // reports to stderr, with a footer when it is a TTY
     * ```
     *
     * @since 2.0.0
     */

    constructor(private readonly config: ConfigInterface, private readonly stream: NodeJS.WriteStream = process.stdout) {
        this.color = !process.env.NO_COLOR;
        this.live = Boolean(stream.isTTY) && !process.env.CI;
    }

    /**
     * Resets the counts and starts the footer.
     *
     * @param sources - The spec files of the run
     *
     * @remarks
     * It prints the banner first, as xBuild does, so every run starts with the logo and the version.
     * On a live run, it hides the cursor, redraws the footer every 80 ms and on a resize,
     * and listens for the process to exit or receive Ctrl+C, so the terminal is never left without a cursor.
     *
     * @example
     * ```ts
     * reporter.start(sources); // the footer shows '0/2 suites'
     * ```
     *
     * @since 2.0.0
     */

    start(sources: Array<string>): void {
        Object.assign(this, { total: sources.length, done: 0, failedSuites: 0, passed: 0, failed: 0, skipped: 0, started: Date.now() });
        this.running.clear();
        this.drawn = [];
        this.stream.write(banner());
        if (!this.live) return;

        this.stop();
        this.stream.write(cursor.hide());
        this.timer = setInterval(() => this.redraw(), 80);
        this.timer.unref?.();
        this.stream.on?.('resize', this.resize);
        process.once('exit', this.restore);
        process.once('SIGINT', this.interrupt);
        this.redraw();
    }

    /**
     * Adds a starting suite to the footer.
     *
     * @param source - The spec file
     * @param runner - The remote runner of the suite
     *
     * @remarks
     * The footer lists the suite with a spinner and its elapsed time until it ends.
     *
     * @example
     * ```ts
     * reporter.suiteStart(source); // the footer gains a line for src/a.spec.ts
     * ```
     *
     * @since 2.0.0
     */

    suiteStart(source: string, runner?: string): void {
        this.running.set(group(source, runner), { source, runner, start: Date.now(), tests: 0, failed: 0 });
    }

    /**
     * Shows the test a suite is on.
     *
     * @param source - The spec file
     * @param test - The test, with the names of the `describe` blocks around it
     * @param runner - The remote runner of the suite
     *
     * @remarks
     * The full name appears after the suite in the footer, and a suite that is not running is ignored.
     *
     * @example
     * ```ts
     * reporter.testStart(source, { path: [ 'parser' ], name: 'reads 1' }); // the footer shows '› parser › reads 1'
     * ```
     *
     * @since 2.0.0
     */

    testStart(source: string, { path, name }: TestStartInterface, runner?: string): void {
        const suite = this.running.get(group(source, runner));
        if (suite) suite.current = [ ...path, name ].join(' › ');
    }

    /**
     * Counts a finished test.
     *
     * @param source - The spec file
     * @param test - The test result
     * @param runner - The remote runner of the suite
     *
     * @remarks
     * A `todo` test counts as skipped in the progress line.
     *
     * @example
     * ```ts
     * reporter.testEnd(source, test); // the progress line shows '1 passed'
     * ```
     *
     * @since 2.0.0
     */

    testEnd(source: string, test: TestResultInterface, runner?: string): void {
        const suite = this.running.get(group(source, runner));
        if (suite) {
            suite.tests++;
            if (test.status === 'failed') suite.failed++;
        }

        if (test.status === 'passed') this.passed++;
        else if (test.status === 'failed') this.failed++;
        else this.skipped++;
    }

    /**
     * Prints a finished suite above the footer.
     *
     * @param result - The suite result
     *
     * @remarks
     * The block lists every test when `verbose` is on, and only the failures otherwise.
     *
     * @example
     * ```ts
     * reporter.suiteEnd(result); // ' PASS  src/a.spec.ts (12 ms)'
     * ```
     *
     * @since 2.0.0
     */

    suiteEnd(result: SuiteResultInterface): void {
        this.done++;
        if (result.failed) this.failedSuites++;
        this.running.delete(group(result.source, result.runner));
        this.write(`${ formatSuite(result, this.config.verbose, !this.config.noStackTrace) }\n`);
    }

    /**
     * Erases the footer and prints the summary.
     *
     * @param summary - The summary of the run
     *
     * @remarks
     * It also stops the redraws and shows the cursor again.
     *
     * @example
     * ```ts
     * reporter.end(summary); // 'Tests: 5 passed, 5 total' and the rest of the summary
     * ```
     *
     * @since 2.0.0
     */

    end(summary: SummaryInterface): void {
        this.write(`\n${ formatSummary(summary, Boolean(this.config.changed || this.config.changedSince)) }\n`, false);
        this.stop();
    }

    /**
     * Stops the footer and gives the cursor back.
     *
     * @remarks
     * It clears the timer and removes the resize, exit, and Ctrl+C listeners that {@link DefaultReporter.start} added.
     * It is safe to call when nothing started.
     *
     * @since 2.0.0
     */

    private stop(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = undefined;
        this.stream.off?.('resize', this.resize);
        process.off('exit', this.restore);
        process.off('SIGINT', this.interrupt);
        if (this.live) this.stream.write(cursor.show());
    }

    /**
     * Erases the footer and shows the cursor when the process leaves mid-run.
     *
     * @remarks
     * An arrow function, so it keeps `this` when it is passed to `process.once` and removed again.
     *
     * @since 2.0.0
     */

    private readonly restore = (): void => {
        this.stream.write(this.clear() + cursor.show());
    };

    /**
     * Ends the run on Ctrl+C with the code that a shell expects.
     *
     * @remarks
     * It erases the footer, shows the cursor, prints that the run was interrupted, and exits with code `130`.
     *
     * @since 2.0.0
     */

    private readonly interrupt = (): void => {
        this.stream.write(`${ this.clear() }${ cursor.show() }${ xterm.yellow('Test run interrupted') }\n`);
        process.exit(130);
    };

    /**
     * Redraws the footer at once for the new width.
     *
     * @remarks
     * An arrow function, so it keeps `this` when it is passed to the stream's `resize` event and removed again.
     *
     * @since 2.0.0
     */

    private readonly resize = (): void => {
        this.redraw();
    };

    /**
     * Writes text above the footer, and draws the footer again under it while the run goes.
     *
     * @param text - The text
     * @param footer - Whether to draw the footer again
     *
     * @remarks
     * Without a footer the text goes straight to the stream.
     * Otherwise one write erases the old footer, adds the text, and draws the new footer under it.
     *
     * @since 2.0.0
     */

    private write(text: string, footer = true): void {
        const body = this.color ? text : strip(text);
        if (!this.live) return void this.stream.write(body);

        const erase = this.clear();
        this.stream.write(erase + body + this.paint(footer ? this.footer() : []));
    }

    /**
     * Replaces the footer on screen with a fresh one.
     *
     * @remarks
     * The timer calls it every 80 ms, which also turns the spinner and updates the times.
     *
     * @since 2.0.0
     */

    private redraw(): void {
        const erase = this.clear();
        this.stream.write(erase + this.paint(this.footer()));
    }

    /**
     * Returns the sequence that erases the footer on screen.
     *
     * @returns The escape sequence, empty when there is no footer
     *
     * @remarks
     * The height is measured at the current width, since a terminal that reflows on resize
     * wraps the old lines to it.
     * It also forgets the footer, so the next call returns an empty string until a new one is drawn.
     *
     * @since 2.0.0
     */

    private clear(): string {
        if (!this.drawn.length) return '';

        const columns = this.columns();
        const height = this.drawn.reduce((rows, line) => rows + Math.max(1, Math.ceil(width(line) / columns)), 0);
        this.drawn = [];

        return `\r${ height > 1 ? cursor.up(height - 1) : '' }${ erase.below() }`;
    }

    /**
     * Joins the footer lines for the screen, each cut to the terminal width so none wraps.
     *
     * @remarks
     * The cut lines are what {@link DefaultReporter.clear} measures next,
     * so the erase matches the rows on screen exactly.
     *
     * @param lines - The footer lines
     * @returns The text, without a final newline so the cursor stays on the footer
     *
     * @since 2.0.0
     */

    private paint(lines: Array<string>): string {
        const columns = this.columns() - 1;
        this.drawn = lines.map(line => cut(line, columns));
        const text = this.drawn.join('\n');

        return this.color ? text : strip(text);
    }

    /**
     * Renders the footer: a blank line, the running suites, and the progress line.
     *
     * @returns The lines
     *
     * @remarks
     * It lists up to {@link MAX_RUNNING} suites and folds the rest into one `… and N more` line.
     *
     * @since 2.0.0
     */

    private footer(): Array<string> {
        const now = Date.now();
        const frame = SPINNER[(now / 80 | 0) % SPINNER.length];
        const lines = [ '' ];

        const running = [ ...this.running.values() ];
        for (const suite of running.slice(0, MAX_RUNNING)) {
            const runner = suite.runner ? ` ${ xterm.cyan(`[${ suite.runner }]`) }` : '';
            const time = xterm.gray(duration(now - suite.start));
            const current = suite.current ? xterm.darkGray(` › ${ suite.current }`) : '';
            lines.push(` ${ xterm.yellow(frame) } ${ short(suite.source) }${ runner } ${ time }${ current }`);
        }

        if (running.length > MAX_RUNNING) lines.push(xterm.gray(`   … and ${ running.length - MAX_RUNNING } more`));
        if (running.length) lines.push('');

        lines.push(this.progress(now));

        return lines;
    }

    /**
     * Renders the progress line: a bar of the suites, the test counts, and the elapsed time.
     *
     * @param now - The current time
     * @returns The line
     *
     * @remarks
     * The bar fits the terminal between 10 and 30 cells and turns red once a suite fails.
     *
     * @since 2.0.0
     */

    private progress(now: number): string {
        const size = Math.max(10, Math.min(30, this.columns() - 60));
        const filled = this.total ? Math.min(size, Math.round(size * this.done / this.total)) : 0;
        const tint = this.failedSuites ? xterm.red : xterm.green;
        const bar = tint('█'.repeat(filled)) + xterm.darkGray('░'.repeat(size - filled));

        const counts = [
            this.failed && xterm.red(`${ this.failed } failed`),
            this.passed && xterm.green(`${ this.passed } passed`),
            this.skipped && xterm.yellow(`${ this.skipped } skipped`)
        ].filter(Boolean);
        const parts = [ `${ this.done }/${ this.total } suites`, ...counts, xterm.gray(duration(now - this.started)) ];

        return ` ${ bar } ${ parts.join(xterm.gray(' · ')) }`;
    }

    /**
     * Returns the terminal width.
     *
     * @returns The columns, `80` when unknown
     *
     * @remarks
     * It never returns fewer than `20`, so a tiny or broken width still leaves room for a line.
     *
     * @since 2.0.0
     */

    private columns(): number {
        return Math.max(20, this.stream.columns || 80);
    }
}

/**
 * Returns the group of a suite: its file, and its runner in a remote run.
 *
 * @param source - The spec file
 * @param runner - The remote runner
 * @returns The group key
 *
 * @remarks
 * A NUL character separates the file from the runner, since no path or runner name holds one.
 *
 * @since 2.0.0
 */

function group(source: string, runner?: string): string {
    return runner ? `${ source }\0${ runner }` : source;
}

/**
 * Cuts a line to a width, keeping its escape sequences and resetting the style when it cuts.
 *
 * @param line - The line, which may hold escape sequences
 * @param columns - The widest the line may be
 * @returns The line, cut with `…` when it was wider
 *
 * @remarks
 * Escape sequences take no width, so they are all kept, and the cut counts only the visible characters.
 * The ellipsis takes the last column, and a reset before it keeps a color from running past the line.
 *
 * @example
 * ```ts
 * cut('abcdef', 4); // 'abc' and a reset, then '…'
 * cut('abc', 4);    // 'abc'
 * ```
 *
 * @since 2.0.0
 */

export function cut(line: string, columns: number): string {
    if (width(line) <= columns) return line;

    let out = '';
    let used = 0;
    for (let index = 0; index < line.length;) {
        const escape = ESCAPE.exec(line.slice(index));
        if (escape) {
            out += escape[0];
            index += escape[0].length;
            continue;
        }

        const char = String.fromCodePoint(line.codePointAt(index)!);
        const size = width(char);
        if (used + size > columns - 1) break;
        out += char;
        used += size;
        index += char.length;
    }

    return `${ out }\x1b[0m…`;
}
