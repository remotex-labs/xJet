/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@config/interfaces/config.interface';
import type { ReporterInterface, SuiteResultInterface, SummaryInterface } from '@report/interfaces/reporter.interface';

/**
 * Imports
 */

import { formatSuite, formatSummary, short } from '@report/format';
import { cursor, erase, privateMode, PrivateMode, strip, width, xterm } from '@remotex-labs/xansi';

/**
 * The frames of the spinner of a running suite.
 *
 * @since 2.0.0
 */

const SPINNER = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

/**
 * The terminal reporter.
 *
 * @remarks
 * Each suite prints once it ends, with its logs and failures, so output never interleaves between suites.
 * On a TTY, a live area below the results shows the running suites, their current test, and a progress bar,
 * redrawn in place at most every 80 ms inside one synchronized update.
 * Anywhere else, such as CI or a pipe, the live area is left out and only plain lines print,
 * without colors unless the stream is a TTY and `NO_COLOR` is unset.
 *
 * @since 2.0.0
 */

export class DefaultReporter implements ReporterInterface {
    /**
     * Whether the live area is drawn.
     *
     * @since 2.0.0
     */

    private readonly live: boolean;

    /**
     * Whether the output keeps its colors; suite messages are colored in the worker, so they are stripped here.
     *
     * @since 2.0.0
     */

    private readonly color: boolean;

    /**
     * The running suites and their current test.
     *
     * @since 2.0.0
     */

    private readonly running = new Map<string, string>();

    /**
     * The number of suites of the run and the number that ended.
     *
     * @since 2.0.0
     */

    private total = 0;
    private done = 0;
    private failed = 0;

    /**
     * The lines that the live area takes now, erased before anything prints.
     *
     * @since 2.0.0
     */

    private height = 0;

    /**
     * The spinner frame and its timer.
     *
     * @since 2.0.0
     */

    private frame = 0;
    private timer?: ReturnType<typeof setInterval>;

    /**
     * The start of the run.
     *
     * @since 2.0.0
     */

    private readonly started = performance.now();

    /**
     * Creates the reporter.
     *
     * @param config - The configuration of the run
     * @param stream - The stream to write to
     *
     * @since 2.0.0
     */

    constructor(private readonly config: ConfigInterface, private readonly stream: NodeJS.WriteStream = process.stdout) {
        this.color = Boolean(stream.isTTY) && !process.env.NO_COLOR;
        this.live = Boolean(stream.isTTY) && !process.env.CI;
    }

    /**
     * Starts the live area.
     *
     * @param sources - The spec files of the run
     *
     * @since 2.0.0
     */

    start(sources: Array<string>): void {
        this.total = sources.length;
        if (!this.live) return;

        this.stream.write(cursor.hide());
        process.once('exit', () => this.stream.write(cursor.show()));
        this.timer = setInterval(() => this.draw(), 80);
        this.timer.unref();
    }

    /**
     * Adds a suite to the live area.
     *
     * @param source - The spec file
     *
     * @since 2.0.0
     */

    suiteStart(source: string): void {
        this.running.set(source, '');
    }

    /**
     * Shows the test that a suite runs now.
     *
     * @param source - The spec file
     * @param path - The describes around the test
     * @param name - The test name
     *
     * @since 2.0.0
     */

    testStart(source: string, path: Array<string>, name: string): void {
        this.running.set(source, [ ...path, name ].join(' › '));
    }

    /**
     * Prints a finished suite above the live area.
     *
     * @param result - The suite result
     *
     * @since 2.0.0
     */

    suiteEnd(result: SuiteResultInterface): void {
        this.running.delete(result.source);
        this.done++;
        if (result.failed) this.failed++;
        this.print(`${ formatSuite(result, this.config.verbose) }\n`);
    }

    /**
     * Prints the summary and removes the live area.
     *
     * @param summary - The summary of the run
     *
     * @since 2.0.0
     */

    end(summary: SummaryInterface): void {
        clearInterval(this.timer);
        this.print(`\n${ formatSummary(summary) }\n`, false);
        if (this.live) this.stream.write(cursor.show());
    }

    /**
     * Prints text above the live area, then draws the live area again.
     *
     * @param text - The text, ending with a newline
     * @param redraw - Whether to draw the live area after the text
     *
     * @since 2.0.0
     */

    private print(text: string, redraw = true): void {
        if (!this.live) {
            this.stream.write(this.color ? text : strip(text));

            return;
        }

        const sync = privateMode(PrivateMode.SynchronizedOutput);
        const body = this.color ? text : strip(text);
        this.stream.write(sync.open + this.clear() + body + (redraw ? this.area() : '') + sync.close);
    }

    /**
     * Redraws the live area in place.
     *
     * @since 2.0.0
     */

    private draw(): void {
        this.frame = (this.frame + 1) % SPINNER.length;
        const sync = privateMode(PrivateMode.SynchronizedOutput);
        this.stream.write(sync.open + this.clear() + this.area() + sync.close);
    }

    /**
     * Returns the sequence that erases the live area.
     *
     * @returns The cursor moves and erases
     *
     * @since 2.0.0
     */

    private clear(): string {
        const sequence = this.height ? cursor.previousLine(this.height) + erase.below() : '';
        this.height = 0;

        return sequence;
    }

    /**
     * Renders the live area: one line per running suite, then the progress bar.
     *
     * @returns The lines, ending with a newline
     *
     * @since 2.0.0
     */

    private area(): string {
        const columns = this.stream.columns || 80;
        const spin = xterm.cyan(SPINNER[this.frame]);
        const lines: Array<string> = [];

        for (const [ source, test ] of this.running) {
            const line = `${ spin } ${ xterm.bold(short(source)) }${ test ? xterm.gray(` › ${ test }`) : '' }`;
            lines.push(fit(line, columns));
        }

        const size = Math.max(10, Math.min(30, columns - 40));
        const filled = this.total ? Math.round(size * this.done / this.total) : 0;
        const bar = (this.failed ? xterm.red : xterm.green)('█'.repeat(filled)) + xterm.gray('░'.repeat(size - filled));
        const elapsed = ((performance.now() - this.started) / 1000).toFixed(1);
        lines.push(fit(`${ bar } ${ this.done }/${ this.total } suites${ this.failed ? xterm.red(`, ${ this.failed } failed`) : '' } ${ xterm.gray(`${ elapsed } s`) }`, columns));
        this.height = lines.length;

        return `${ lines.join('\n') }\n`;
    }
}

/**
 * Cuts a line to the terminal width, so the live area never wraps and its height stays exact.
 *
 * @param line - The line, colors included
 * @param columns - The terminal width
 * @returns The line, cut with an ellipsis when too wide
 *
 * @since 2.0.0
 */

function fit(line: string, columns: number): string {
    if (width(line) < columns) return line;
    let out = '';
    let used = 0;
    for (const char of strip(line)) {
        if (used >= columns - 2) break;
        out += char;
        used += width(char);
    }

    return `${ out }…`;
}
