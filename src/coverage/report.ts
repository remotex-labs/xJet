/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageOptionsInterface } from '@config/interfaces/config.interface';
import type { CoverageCollector, FileCoverageInterface, MetricInterface } from '@coverage/coverage';

/**
 * Imports
 */

import { short } from '@report/format';
import { join, resolve } from 'node:path';
import { xterm } from '@remotex-labs/xansi';
import { mkdirSync, writeFileSync } from 'node:fs';

/**
 * Formats a metric as a percentage, `100` when there is nothing to cover.
 *
 * @param metric - The metric
 * @returns The percentage with two decimals
 *
 * @since 2.0.0
 */

function percent(metric: MetricInterface): number {
    return metric.total ? Math.floor(metric.covered / metric.total * 10000) / 100 : 100;
}

/**
 * Colors a percentage: green from 80, yellow from 50, red below.
 *
 * @param value - The percentage
 * @param text - The text to color
 * @returns The colored text
 *
 * @since 2.0.0
 */

function paint(value: number, text: string): string {
    return (value >= 80 ? xterm.green : value >= 50 ? xterm.yellow : xterm.red)(text);
}

/**
 * Compresses line numbers into ranges, such as `3-5, 9`.
 *
 * @param lines - The sorted line numbers
 * @returns The ranges
 *
 * @since 2.0.0
 */

function ranges(lines: Array<number>): string {
    const parts: Array<string> = [];
    for (let index = 0; index < lines.length; index++) {
        const start = lines[index];
        while (lines[index + 1] === lines[index] + 1) index++;
        parts.push(start === lines[index] ? `${ start }` : `${ start }-${ lines[index] }`);
    }

    return parts.join(', ');
}

/**
 * Renders the coverage table for the terminal.
 *
 * @param collector - The collected coverage
 * @returns The table: one row per file, the uncovered lines, and a total row
 *
 * @since 2.0.0
 */

export function textReport(collector: CoverageCollector): string {
    const files = [ ...collector.files.values() ].sort((a, b) => a.file.localeCompare(b.file));
    const rows = files.map(file => row(short(file.file), collector.metrics(file), uncovered(file)));
    rows.push(row('All files', collector.metrics(), ''));

    const nameWidth = Math.max(9, ...rows.map(cells => cells[0].length));
    const line = (cells: Array<string>, color = false): string => {
        const [ name, ...rest ] = cells;
        const values = rest.slice(0, 3).map(value => color ? paint(Number(value), value.padStart(9)) : value.padStart(9));

        return `${ name.padEnd(nameWidth) } │${ values.join(' │') } │ ${ rest[3] }`;
    };

    const rule = `${ '─'.repeat(nameWidth) }─┼${ Array(3).fill('─'.repeat(9)).join('─┼') }─┼${ '─'.repeat(16) }`;

    return [
        xterm.bold(line([ 'File', '% Lines', '% Funcs', '% Branch', 'Uncovered lines' ])),
        rule,
        ...rows.slice(0, -1).map(cells => line(cells, true)),
        rule,
        xterm.bold(line(rows[rows.length - 1], true))
    ].join('\n');
}

/**
 * Builds the cells of a table row.
 *
 * @param name - The file name
 * @param metrics - The metrics of the file
 * @param missing - The uncovered line ranges
 * @returns The cells
 *
 * @since 2.0.0
 */

function row(name: string, metrics: ReturnType<CoverageCollector['metrics']>, missing: string): Array<string> {
    return [ name, percent(metrics.lines).toFixed(2), percent(metrics.functions).toFixed(2), percent(metrics.branches).toFixed(2), missing ];
}

/**
 * Lists the uncovered lines of a file as ranges.
 *
 * @param file - The file coverage
 * @returns The ranges, cut to 40 characters
 *
 * @since 2.0.0
 */

function uncovered(file: FileCoverageInterface): string {
    const lines = [ ...file.lines ].filter(([ , count ]) => count === 0).map(([ line ]) => line).sort((a, b) => a - b);
    const text = ranges(lines);

    return text.length > 40 ? `${ text.slice(0, 39) }…` : text;
}

/**
 * Renders the coverage as LCOV, the format that Codecov, Coveralls, and editor plugins read.
 *
 * @param collector - The collected coverage
 * @returns The `lcov.info` content
 *
 * @since 2.0.0
 */

export function lcovReport(collector: CoverageCollector): string {
    const out: Array<string> = [];
    for (const file of collector.files.values()) {
        const metrics = collector.metrics(file);
        out.push('TN:', `SF:${ file.file }`);

        for (const fn of file.functions.values()) out.push(`FN:${ fn.line },${ fn.name }`);
        for (const fn of file.functions.values()) out.push(`FNDA:${ fn.count },${ fn.name }`);
        out.push(`FNF:${ metrics.functions.total }`, `FNH:${ metrics.functions.covered }`);

        let index = 0;
        for (const branch of file.branches.values()) out.push(`BRDA:${ branch.line },${ index },${ index++ },${ branch.count }`);
        out.push(`BRF:${ metrics.branches.total }`, `BRH:${ metrics.branches.covered }`);

        for (const [ line, count ] of [ ...file.lines ].sort(([ a ], [ b ]) => a - b)) out.push(`DA:${ line },${ count }`);
        out.push(`LF:${ metrics.lines.total }`, `LH:${ metrics.lines.covered }`, 'end_of_record');
    }

    return `${ out.join('\n') }\n`;
}

/**
 * Renders the coverage as JSON: per file, the metrics and the hit count of every line.
 *
 * @param collector - The collected coverage
 * @returns The JSON text
 *
 * @since 2.0.0
 */

export function jsonReport(collector: CoverageCollector): string {
    const files = Object.fromEntries([ ...collector.files.values() ].map(file => [
        file.file, {
            ...collector.metrics(file),
            lines: Object.fromEntries(file.lines),
            functions: [ ...file.functions.values() ],
            branches: [ ...file.branches.values() ]
        }
    ]));

    return JSON.stringify({ total: collector.metrics(), files }, null, 2);
}

/**
 * Writes the configured coverage reports and checks the thresholds.
 *
 * @param collector - The collected coverage
 * @param options - The coverage settings
 * @param write - Receives the text report for the terminal
 * @returns The threshold failures, empty when every threshold is met
 *
 * @since 2.0.0
 */

export function writeCoverage(collector: CoverageCollector, options: CoverageOptionsInterface, write: (text: string) => void): Array<string> {
    const directory = resolve(options.directory);
    for (const reporter of options.reporters) {
        if (reporter === 'text') write(`\n${ textReport(collector) }\n`);
        else {
            mkdirSync(directory, { recursive: true });
            if (reporter === 'lcov') writeFileSync(join(directory, 'lcov.info'), lcovReport(collector));
            else writeFileSync(join(directory, 'coverage.json'), jsonReport(collector));
        }
    }

    const metrics = collector.metrics();
    const failures: Array<string> = [];
    for (const [ name, minimum ] of Object.entries(options.thresholds ?? {})) {
        const actual = percent(metrics[<keyof typeof metrics> name]);
        if (minimum !== undefined && actual < minimum) failures.push(`Coverage for ${ name } (${ actual }%) is below the threshold of ${ minimum }%.`);
    }

    return failures;
}
