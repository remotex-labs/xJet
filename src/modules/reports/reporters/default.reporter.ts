/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { ReporterInterface } from '@reports/interfaces/reports-module.interface';
import type { SuiteResultInterface, SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { cursor, erase, strip, width, xterm } from '@remotex-labs/xansi';
import { duration, formatSuite, formatSummary, short } from '@reports/components/format.component';

/**
 * The frames of the spinner of a running suite.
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
 * Matches one escape sequence at the start of a string.
 *
 * @since 2.0.0
 */

const ESCAPE = /^\x1b\[[0-9;?]*[ -/]*[@-~]/;

/**
 * A suite while it runs.
 *
 * @since 2.0.0
 */

interface RunningInterface {
    source: string;
    runner?: string;
    start: number;
    tests: number;
    failed: number;
    current?: string;
}

/**
 * The terminal reporter.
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
 * @since 1.0.0
 */

export class DefaultReporter implements ReporterInterface {
    /**
     * Whether the run draws a live footer, and whether the output keeps its colors.
     *
     * @since 2.0.0
     */

    private readonly live: boolean;
    private readonly color: boolean;

    /**
     * The running suites, by group.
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
     * Redraws the footer while the run goes.
     *
     * @since 2.0.0
     */

    private timer?: NodeJS.Timeout;

    /**
     * The counts of the run so far.
     *
     * @since 2.0.0
     */

    private total = 0;
    private done = 0;
    private failedSuites = 0;
    private passed = 0;
    private failed = 0;
    private skipped = 0;
    private started = Date.now();

    /**
     * Creates the reporter.
     *
     * @param config - The configuration of the run
     * @param stream - The stream to write to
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
     * @since 2.0.0
     */

    start(sources: Array<string>): void {
        Object.assign(this, { total: sources.length, done: 0, failedSuites: 0, passed: 0, failed: 0, skipped: 0, started: Date.now() });
        this.running.clear();
        this.drawn = [];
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
     * @since 2.0.0
     */

    suiteStart(source: string, runner?: string): void {
        this.running.set(group(source, runner), { source, runner, start: Date.now(), tests: 0, failed: 0 });
    }

    /**
     * Shows the test a suite is on.
     *
     * @param source - The spec file
     * @param path - The describes around the test
     * @param name - The test name
     * @param runner - The remote runner of the suite
     *
     * @since 2.0.0
     */

    testStart(source: string, path: Array<string>, name: string, runner?: string): void {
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
     * @since 2.0.0
     */

    suiteEnd(result: SuiteResultInterface): void {
        this.done++;
        if (result.failed) this.failedSuites++;
        this.running.delete(group(result.source, result.runner));
        this.write(`${ formatSuite(result, this.config.verbose) }\n`);
    }

    /**
     * Erases the footer and prints the summary.
     *
     * @param summary - The summary of the run
     *
     * @since 2.0.0
     */

    end(summary: SummaryInterface): void {
        this.write(`\n${ formatSummary(summary) }\n`, false);
        this.stop();
    }

    /**
     * Stops the footer and gives the cursor back.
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
     * @since 2.0.0
     */

    private readonly restore = (): void => {
        this.stream.write(this.clear() + cursor.show());
    };

    /**
     * Ends the run on Ctrl+C with the code a shell expects.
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
     * @since 2.0.0
     */

    private redraw(): void {
        const erase = this.clear();
        this.stream.write(erase + this.paint(this.footer()));
    }

    /**
     * Returns the sequence that erases the footer on screen.
     *
     * @remarks
     * The height is measured at the current width, since a terminal that reflows on resize
     * wraps the old lines to it.
     *
     * @returns The escape sequence, empty when there is no footer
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
     * The cut lines are what {@link DefaultReporter.clear} measures next, so the erase matches the rows on screen exactly.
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
     * @since 2.0.0
     */

    private progress(now: number): string {
        const size = Math.max(10, Math.min(30, this.columns() - 60));
        const filled = this.total ? Math.round(size * this.done / this.total) : 0;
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
