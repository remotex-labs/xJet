/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { KeyInterface } from '@remotex-labs/xansi';
import type { ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';
import type { RowInterface, RowStateType } from '@reports/components/interfaces/results-component.interface';

/**
 * Imports
 */

import { navigate, Node, xterm } from '@remotex-labs/xansi';
import { short } from '@reports/components/format.component';

/**
 * The frames of the spinner of a running row.
 *
 * @since 2.0.0
 */

const SPINNER = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

/**
 * The live list of spec files and their tests.
 *
 * @remarks
 * Rows are one flat list: a row per file, then a row per test as the worker starts it, kept under its file
 * even while several suites run at once.
 * The list keeps its counts as states change, so nothing is ever recounted,
 * and a frame paints only the rows in view, however long the run.
 * It follows the newest running row until a navigation key moves the cursor; End follows again.
 *
 * @since 2.0.0
 */

export class Results extends Node {
    /**
     * The list takes keys, so the arrows, the wheel, Page Up, Page Down, Home, and End scroll it.
     *
     * @since 2.0.0
     */

    override focusable = true;

    /**
     * The number of test rows in each state.
     *
     * @since 2.0.0
     */

    readonly counts: Record<RowStateType, number> = { running: 0, passed: 0, failed: 0, skipped: 0, todo: 0 };

    /**
     * Every row, files and tests.
     *
     * @since 2.0.0
     */

    readonly rows: Array<RowInterface> = [];

    /**
     * The first row in view, the selected row, and whether the selection follows the newest running row.
     *
     * @since 2.0.0
     */

    offset = 0;
    cursor = 0;
    follow = true;

    /**
     * Turns the group of a file row into the text it shows, the short path by default.
     *
     * @remarks
     * A reporter that runs the same file several times, such as once per remote runner, gives each run its own group
     * and its own label.
     *
     * @since 2.0.0
     */

    label: (source: string) => string = short;

    /**
     * The row of each running file and test, by key.
     *
     * @since 2.0.0
     */

    private readonly index = new Map<string, RowInterface>();

    /**
     * The last row of each file, which the next test of the file goes after.
     *
     * @since 2.0.0
     */

    private readonly last = new Map<string, RowInterface>();

    /**
     * The furthest row that has started.
     *
     * @since 2.0.0
     */

    private frontier = 0;

    /**
     * The selected row.
     *
     * @since 2.0.0
     */

    get selected(): RowInterface | undefined {
        return this.rows[this.cursor];
    }

    /**
     * Adds the row of a spec file that starts.
     *
     * @param source - The spec file
     *
     * @since 2.0.0
     */

    file(source: string): void {
        this.index.set(source, this.insert({ source, state: 'running', start: Date.now(), errors: [] }));
    }

    /**
     * Adds the row of a test that starts.
     *
     * @param source - The spec file
     * @param name - The full test name
     *
     * @since 2.0.0
     */

    start(source: string, name: string): void {
        this.counts.running++;
        this.index.set(`${ source }\0${ name }`, this.insert({ source, name, state: 'running', start: Date.now(), errors: [] }));
    }

    /**
     * Sets the final state of a test, adding its row when it never started, as for a skipped test.
     *
     * @param source - The spec file
     * @param name - The full test name
     * @param state - How the test ended
     * @param errors - Why it failed
     * @param ms - Its run time
     *
     * @since 2.0.0
     */

    end(source: string, name: string, state: RowStateType, errors: Array<ResolvedErrorInterface>, ms: number): void {
        const key = `${ source }\0${ name }`;
        const known = this.index.get(key);
        const row = known ?? this.insert({ source, name, state, start: Date.now(), errors });
        if (known) this.counts.running--;
        this.index.delete(key);

        this.counts[state]++;
        Object.assign(row, { state, errors, ms });
        this.update();
    }

    /**
     * Sets the final state of a spec file.
     *
     * @param source - The spec file
     * @param failed - Whether a test or the file failed
     * @param errors - The errors of the file itself
     * @param ms - Its run time
     *
     * @since 2.0.0
     */

    done(source: string, failed: boolean, errors: Array<ResolvedErrorInterface>, ms: number): void {
        const row = this.index.get(source);
        if (row) Object.assign(row, { state: failed ? 'failed' : 'passed', errors, ms });
        this.index.delete(source);
        this.last.delete(source);
        this.update();
    }

    /**
     * Scrolls with the navigation keys.
     *
     * @param key - The key
     * @returns `true` when the key moved the selection
     *
     * @since 2.0.0
     */

    key(key: KeyInterface): boolean {
        const rows = navigate(key, Math.max(1, this.h - 1));
        if (!rows) return false;

        this.cursor = Math.max(0, Math.min(this.rows.length - 1, this.cursor + rows));
        this.follow = rows === Infinity;

        return true;
    }

    /**
     * Paints the rows in view, their times, and a scrollbar when the list is taller than the view.
     *
     * @since 2.0.0
     */

    draw(): void {
        const inner = this.w - 1;
        if (this.follow) this.cursor = this.frontier;
        if (this.cursor < this.offset) this.offset = this.cursor;
        if (this.cursor >= this.offset + this.h) this.offset = this.cursor - this.h + 1;
        this.offset = Math.max(0, Math.min(this.offset, this.rows.length - this.h));

        const frame = SPINNER[(Date.now() / 80 | 0) % SPINNER.length];
        for (let line = 0; line < this.h; line++) {
            const index = this.offset + line;
            const row = this.rows[index];
            if (!row) break;

            const mark = index === this.cursor && this.focused ? xterm.cyan('❯') : ' ';
            const icon = {
                running: xterm.yellow(frame),
                passed: xterm.green('✓'),
                failed: xterm.red('✗'),
                skipped: xterm.yellow('↓'),
                todo: xterm.magenta('✎')
            }[row.state];
            const time = row.state === 'running' ? Date.now() - row.start : row.ms;

            this.line(line, row.name === undefined ? `${ mark } ${ icon } ${ xterm.bold(this.label(row.source)) }` : `${ mark }   ${ icon } ${ row.name }`);
            if (time !== undefined) this.line(line, xterm.darkGray(`${ Math.round(time) }ms`.padStart(8)), inner - 8);
        }

        if (this.rows.length > this.h) {
            const size = Math.max(1, Math.round(this.h * this.h / this.rows.length));
            const top = Math.round(this.offset / (this.rows.length - this.h) * (this.h - size));
            for (let line = 0; line < this.h; line++) this.line(line, line >= top && line < top + size ? xterm.gray('┃') : xterm.darkGray('│'), inner);
        }

        if (this.index.size) this.update(80);
    }

    /**
     * Inserts a row after the last row of its file, or at the end for a new file; a running row becomes the frontier.
     *
     * @param row - The row
     * @returns The row
     *
     * @since 2.0.0
     */

    private insert(row: RowInterface): RowInterface {
        const after = this.last.get(row.source);
        const at = after ? this.rows.indexOf(after) + 1 : this.rows.length;
        this.rows.splice(at, 0, row);
        this.last.set(row.source, row);
        if (row.state === 'running') this.frontier = at;
        else if (at <= this.frontier) this.frontier++;
        this.update();

        return row;
    }
}
