/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Box } from '@remotex-labs/xansi';
import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { ReporterInterface } from '@reports/interfaces/reports-module.interface';
import type { SuiteResultInterface, SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { Live } from '@reports/components/live.component';
import { Results } from '@reports/components/results.component';
import { column, Progress, row, Screen, strip, xterm } from '@remotex-labs/xansi';
import { duration, formatError, formatSuite, formatSummary, fullName, short } from '@reports/components/format.component';

/**
 * The terminal reporter.
 *
 * @remarks
 * On a TTY outside CI, the run draws on a full screen built with `@remotex-labs/xansi`:
 * a header with the counts, a `Tests` list of every file and test as it runs, a `Details` pane
 * with the failure of the selected row, and a progress bar of the suites.
 * The list follows the running tests until a navigation key scrolls it, and End follows again.
 * The layout adapts to the terminal: details on the right from 120 columns, below on a normal terminal,
 * and hidden below 22 rows.
 * When the run ends, the screen closes and the `PASS` / `FAIL` report prints, so the report is what stays
 * in the shell history; Ctrl+C or `q` before the end prints one line and exits with 130.
 *
 * Anywhere else, such as CI or a pipe, each suite prints as it finishes, with its colors.
 * Colors are removed only when `NO_COLOR` is set, wherever the output goes.
 *
 * @since 1.0.0
 */

export class DefaultReporter implements ReporterInterface {
    /**
     * Whether the run draws on a screen, and whether the output keeps its colors.
     *
     * @since 2.0.0
     */

    private readonly live: boolean;
    private readonly color: boolean;

    /**
     * The screen of the run, while it is open.
     *
     * @since 2.0.0
     */

    private screen?: Screen;

    /**
     * The widgets of the screen.
     *
     * @since 2.0.0
     */

    private results = new Results();
    private readonly bar = new Progress();
    private details?: Box;
    private body?: Box;

    /**
     * The finished suites, printed when the screen closes.
     *
     * @since 2.0.0
     */

    private completed: Array<SuiteResultInterface> = [];

    /**
     * The number of suites, the finished and failed ones, the start of the run, and whether it finished.
     *
     * @since 2.0.0
     */

    private total = 0;
    private done = 0;
    private failed = 0;
    private started = Date.now();
    private finished = false;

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
     * Opens the screen for a run.
     *
     * @param sources - The spec files of the run
     *
     * @since 2.0.0
     */

    start(sources: Array<string>): void {
        Object.assign(this, { total: sources.length, done: 0, failed: 0, started: Date.now(), finished: false, completed: [] });
        this.results = new Results();
        this.results.label = (key: string): string => {
            const [ source, runner ] = key.split('\0');

            return runner ? `${ short(source) } ${ xterm.cyan(`[${ runner }]`) }` : short(source);
        };
        this.bar.set({ value: 0, total: sources.length, label: 'suites' });
        if (this.live) this.open();
    }

    /**
     * Adds a starting suite to the list.
     *
     * @param source - The spec file
     * @param runner - The remote runner of the suite
     *
     * @since 2.0.0
     */

    suiteStart(source: string, runner?: string): void {
        this.results.file(group(source, runner));
    }

    /**
     * Adds a starting test to the list.
     *
     * @param source - The spec file
     * @param path - The describes around the test
     * @param name - The test name
     * @param runner - The remote runner of the suite
     *
     * @since 2.0.0
     */

    testStart(source: string, path: Array<string>, name: string, runner?: string): void {
        this.results.start(group(source, runner), [ ...path, name ].join(' › '));
    }

    /**
     * Sets the result of a test in the list.
     *
     * @param source - The spec file
     * @param test - The test result
     * @param runner - The remote runner of the suite
     *
     * @since 2.0.0
     */

    testEnd(source: string, test: TestResultInterface, runner?: string): void {
        this.results.end(group(source, runner), fullName(test), test.status, test.errors, test.duration);
    }

    /**
     * Records a finished suite, printing it at once when there is no screen.
     *
     * @param result - The suite result
     *
     * @since 2.0.0
     */

    suiteEnd(result: SuiteResultInterface): void {
        this.done++;
        if (result.failed) this.failed++;
        this.completed.push(result);
        this.results.done(group(result.source, result.runner), result.failed, result.errors, result.duration);
        this.bar.set({ value: this.done });
        if (!this.screen) this.print(`${ formatSuite(result, this.config.verbose) }\n`);
    }

    /**
     * Closes the screen and prints the report and the summary.
     *
     * @param summary - The summary of the run
     *
     * @since 2.0.0
     */

    end(summary: SummaryInterface): void {
        this.finished = true;
        if (this.screen) {
            this.screen.close();
            this.screen = undefined;
            this.print(this.completed.map(result => `${ formatSuite(result, this.config.verbose) }\n`).join(''));
        }

        this.print(`\n${ formatSummary(summary) }\n`);
    }

    /**
     * Builds the screen and its layout.
     *
     * @since 2.0.0
     */

    private open(): void {
        const header = new Live(() => this.header()).set({ height: 1 });
        const tests = column(this.results).set({ border: 'round', title: 'Tests', grow: 1 });
        this.details = column(new Live(() => this.detail())).set({ border: 'round', title: 'Details' });
        this.body = row(tests, this.details).set({ grow: 1 });

        const screen = new Screen(column(header, this.body, this.bar), { mouse: true, output: this.stream });
        screen.on('resize', ({ columns, rows }) => this.fit(columns, rows));
        screen.on('key', ({ key, used }) => {
            if (!used && key.name === 'q') screen.close();
        });

        screen.on('exit', () => {
            if (this.finished) return;
            this.stream.write(`${ xterm.yellow('Test run interrupted') }\n`);
            process.exit(130);
        });

        this.fit(this.stream.columns || 80, this.stream.rows || 24);
        screen.focus(this.results);
        this.screen = screen;
    }

    /**
     * Arranges the panes for the terminal size.
     *
     * @param columns - The terminal width
     * @param rows - The terminal height
     *
     * @since 2.0.0
     */

    private fit(columns: number, rows: number): void {
        if (columns >= 120) {
            this.body?.set({ direction: 'row' });
            this.details?.set({ width: 50, height: undefined });
        } else {
            this.body?.set({ direction: 'column' });
            this.details?.set({ width: undefined, height: rows < 22 ? 0 : 8 });
        }
    }

    /**
     * Renders the header line: the state of the run, the counts, and the elapsed time.
     *
     * @returns The header
     *
     * @since 2.0.0
     */

    private header(): string {
        const { counts } = this.results;
        const parts = [
            this.finished ? 'done' : 'running',
            counts.failed && xterm.red(`${ counts.failed } failed`),
            xterm.green(`${ counts.passed } passed`),
            counts.skipped + counts.todo && xterm.yellow(`${ counts.skipped + counts.todo } skipped`),
            counts.running && xterm.cyan(`${ counts.running } running`),
            this.total - this.done && xterm.gray(`${ this.total - this.done } pending`)
        ].filter(Boolean);

        return `${ xterm.inverse.bold(' xJet ') } ${ parts.join(xterm.gray(' · ')) } ${ xterm.gray(`in ${ duration(Date.now() - this.started) }`) }`;
    }

    /**
     * Renders the details of the selected row: its errors, or its state.
     *
     * @returns The details text
     *
     * @since 2.0.0
     */

    private detail(): string {
        const selected = this.results.selected;
        if (!selected) return xterm.gray('Select a test to see its details.');

        const title = xterm.bold(selected.name ?? this.results.label(selected.source));
        if (!selected.errors.length) return `${ title }\n${ xterm.gray(selected.state) }`;

        return [ title, '', ...selected.errors.map(error => formatError(error, '')) ].join('\n');
    }

    /**
     * Writes text, without colors when `NO_COLOR` is set.
     *
     * @param text - The text
     *
     * @since 2.0.0
     */

    private print(text: string): void {
        this.stream.write(this.color ? text : strip(text));
    }
}

/**
 * Returns the group of a suite in the live list: its file, and its runner in a remote run.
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
