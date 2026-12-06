/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';
import type { CoverageReporterOptionsInterface } from '@interfaces/configuration.interface';
import type { FileCoverageInterface, MetricsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { relative } from 'node:path';
import { xterm } from '@remotex-labs/xansi';
import { toPosix } from '@components/glob.component';
import { isFull, percent, sumMetrics, watermark } from '@coverage/components/metric.component';

/**
 * The headers of the percentage columns, in Istanbul's order, with the metric each one shows.
 *
 * @since 2.0.0
 */

const COLUMNS = [
    [ '% Stmts', 'statements' ],
    [ '% Branch', 'branches' ],
    [ '% Funcs', 'functions' ],
    [ '% Lines', 'lines' ]
] as const;

/**
 * The header of the uncovered lines column.
 *
 * @since 2.0.0
 */

const MISSING = 'Uncovered Line #s';

/**
 * Renders the coverage table, laid out as Jest's `text` reporter lays it out.
 *
 * @param collector - The collected coverage
 * @param options - The reporter options: `skipFull`, `skipEmpty`, and `maxCols`
 * @param cwd - The project folder that the paths are relative to
 * @returns The table
 *
 * @remarks
 * The `All files` row comes first, then a row per folder with its files under it, indented.
 * Percentages read as Istanbul prints them, such as `85.71`, `50`, or `100`,
 * and each one is green from 80, yellow from 50, and red below.
 * The uncovered lines of a file are ranges, such as `3-5,9`; a list too long for `maxCols` keeps its end after `...`, as Istanbul does.
 *
 * @example
 * ```text
 * -----------|---------|----------|---------|---------|-------------------
 * File       | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
 * -----------|---------|----------|---------|---------|-------------------
 * All files  |   92.85 |       50 |     100 |   92.85 |
 *  src       |   92.85 |       50 |     100 |   92.85 |
 *   math.ts  |    87.5 |       50 |     100 |    87.5 | 8
 * -----------|---------|----------|---------|---------|-------------------
 * ```
 *
 * @since 2.0.0
 */

export function textReport(collector: CollectorService, options: CoverageReporterOptionsInterface = {}, cwd: string = process.cwd()): string {
    const folders = new Map<string, Array<FileCoverageInterface>>();
    for (const file of [ ...collector.files.values() ].sort((a, b) => a.file.localeCompare(b.file))) {
        const metrics = collector.metrics(file);
        if (options.skipEmpty && metrics.statements.total === 0) continue;
        if (options.skipFull && isFull(metrics)) continue;

        const folder = toPosix(relative(cwd, file.file)).split('/').slice(0, -1).join('/');
        folders.set(folder, [ ...folders.get(folder) ?? [], file ]);
    }

    const rows: Array<[ string, MetricsInterface, string ]> = [[ 'All files', collector.metrics(), '' ]];
    for (const [ folder, files ] of [ ...folders ].sort(([ a ], [ b ]) => a.localeCompare(b))) {
        if (folder) rows.push([ ` ${ folder }`, sumMetrics(files.map(file => collector.metrics(file))), '' ]);
        for (const file of files) {
            const name = toPosix(relative(cwd, file.file)).split('/').pop()!;
            rows.push([ `${ folder ? '  ' : ' ' }${ name }`, collector.metrics(file), uncovered(file) ]);
        }
    }

    const nameWidth = Math.max(4, ...rows.map(([ name ]) => name.length));
    const fixed = nameWidth + COLUMNS.reduce((sum, [ header ]) => sum + header.length + 3, 0) + 3;
    const missingWidth = Math.max(MISSING.length, (options.maxCols ?? (process.stdout.columns || 100)) - fixed - 1);
    const rule = [ '-'.repeat(nameWidth + 1), ...COLUMNS.map(([ header ]) => '-'.repeat(header.length + 2)), '-'.repeat(missingWidth + 2) ].join('|');

    const line = ([ name, metrics, missing ]: [ string, MetricsInterface, string ]): string => {
        const cells = COLUMNS.map(([ header, metric ]) => {
            const value = percent(metrics[metric]);

            return color(value, String(value).padStart(header.length));
        });

        // Cut from the front, as Istanbul does, so the last uncovered lines stay in view
        const shown = missing.length > missingWidth ? `...${ missing.slice(missing.length - Math.max(0, missingWidth - 3)) }` : missing;

        return [ color(percent(metrics.lines), name.padEnd(nameWidth)), ...cells, xterm.red(shown.padEnd(missingWidth)) ].join(' | ') + ' ';
    };

    const header = [ 'File'.padEnd(nameWidth), ...COLUMNS.map(([ title ]) => title), MISSING.padEnd(missingWidth) ].join(' | ') + ' ';

    return [ rule, header, rule, ...rows.map(line), rule ].join('\n');
}

/**
 * Colors text by the watermark of a percentage.
 *
 * @param value - The percentage
 * @param text - The text to color
 * @returns The colored text
 *
 * @since 2.0.0
 */

export function color(value: number, text: string): string {
    const level = watermark(value);

    return (level === 'high' ? xterm.green : level === 'medium' ? xterm.yellow : xterm.red)(text);
}

/**
 * Lists the uncovered lines of a file as ranges, the way Istanbul writes them.
 *
 * @param file - The file coverage
 * @returns The ranges, such as `3-5,9`
 *
 * @since 2.0.0
 */

export function uncovered(file: FileCoverageInterface): string {
    const lines = [ ...file.lines ].filter(([ , count ]) => count === 0).map(([ line ]) => line).sort((a, b) => a - b);
    const parts: Array<string> = [];
    for (let index = 0; index < lines.length; index++) {
        const start = lines[index];
        while (lines[index + 1] === lines[index] + 1) index++;
        parts.push(start === lines[index] ? `${ start }` : `${ start }-${ lines[index] }`);
    }

    return parts.join(',');
}
