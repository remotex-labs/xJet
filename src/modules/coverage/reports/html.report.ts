/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';
import type { CoverageReporterOptionsInterface } from '@interfaces/configuration.interface';
import type { FileCoverageInterface, MetricsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { dirname, join, relative } from 'node:path';
import { toPosix } from '@components/glob.component';
import { escapeXml } from '@components/xml.component';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isFull, percent, sumMetrics, watermark } from '@coverage/components/metric.component';

/**
 * The styles shared by every page.
 *
 * @since 2.0.0
 */

const STYLE = `
body{font:14px/1.4 system-ui,sans-serif;margin:24px;color:#222}h1{font-size:20px}a{color:#0b62c4;text-decoration:none}
table{border-collapse:collapse;width:100%}th,td{padding:4px 8px;border-bottom:1px solid #e4e4e4;text-align:right}
th:first-child,td:first-child{text-align:left}.high{background:#e6f5d0}.medium{background:#fff4c2}.low{background:#fce1e5}
.summary span{margin-right:16px}pre{margin:0;font:13px/1.5 ui-monospace,monospace}
.code td{padding:0 8px;border:0;text-align:left;vertical-align:top}.code .n{color:#999;text-align:right;user-select:none}
.code .c{color:#777;text-align:right}.hit{background:#e6f5d0}.miss{background:#fce1e5}
@media (prefers-color-scheme:dark){body{background:#1b1b1f;color:#ddd}a{color:#6cb6ff}th,td{border-color:#333}
.high,.hit{background:#1f3a1f}.medium{background:#3a3418}.low,.miss{background:#45202a}}`;

/**
 * Writes the HTML coverage report: an index of every folder and file, and a page per file with its source.
 *
 * @param collector - The collected coverage
 * @param directory - The folder to write the report to
 * @param options - The reporter options; `skipEmpty` leaves out files with nothing to cover
 * @param cwd - The project folder, which the paths are relative to
 *
 * @remarks
 * The index lists the four metrics of the run, of each folder, and of each file,
 * colored by Istanbul's watermarks. A file page shows every line with its hit count,
 * run lines in green and lines that never ran in red.
 * It is what Jest's `html` reporter writes, and what `lcov` writes into `lcov-report/`.
 *
 * @since 2.0.0
 */

export function htmlReport(collector: CollectorService, directory: string, options: CoverageReporterOptionsInterface = {}, cwd: string = process.cwd()): void {
    const files = [ ...collector.files.values() ]
        .filter(file => !options.skipEmpty || collector.metrics(file).statements.total > 0)
        .sort((a, b) => a.file.localeCompare(b.file));

    const folders = new Map<string, Array<FileCoverageInterface>>();
    for (const file of files) {
        const folder = toPosix(relative(cwd, dirname(file.file)));
        folders.set(folder, [ ...folders.get(folder) ?? [], file ]);
    }

    const rows: Array<string> = [];
    for (const [ folder, list ] of folders) {
        if (folder) rows.push(row(`<strong>${ escapeXml(folder) }/</strong>`, sumMetrics(list.map(file => collector.metrics(file)))));
        for (const file of list) {
            // A file outside the project gets its pages under `_external`, so nothing is written outside the report
            const path = toPosix(relative(cwd, file.file)).replace(/^(\.\.\/)+/, '_external/');
            const name = path.split('/').pop()!;
            rows.push(row(`${ folder ? '&nbsp;&nbsp;' : '' }<a href="${ escapeXml(path) }.html">${ escapeXml(name) }</a>`, collector.metrics(file)));
            writePage(join(directory, `${ path }.html`), filePage(file, path, collector.metrics(file), depth(path)));
        }
    }

    const head = '<tr><th>File</th><th>Statements</th><th>Branches</th><th>Functions</th><th>Lines</th></tr>';
    const body = `<h1>All files</h1>${ summary(collector.metrics()) }<table>${ head }${ rows.join('') }</table>`;
    writePage(join(directory, 'index.html'), page('Coverage report', body));
}

/**
 * Renders one row of the index.
 *
 * @param name - The name cell, as HTML
 * @param metrics - The metrics of the row
 * @returns The row
 *
 * @since 2.0.0
 */

function row(name: string, metrics: MetricsInterface): string {
    const cells = ([ 'statements', 'branches', 'functions', 'lines' ] as const).map(metric => {
        const value = percent(metrics[metric]);

        return `<td class="${ watermark(value) }">${ value }% <small>(${ metrics[metric].covered }/${ metrics[metric].total })</small></td>`;
    });

    return `<tr><td class="${ isFull(metrics) ? 'high' : watermark(percent(metrics.lines)) }">${ name }</td>${ cells.join('') }</tr>`;
}

/**
 * Renders the totals above a table or a source.
 *
 * @param metrics - The metrics
 * @returns The summary line
 *
 * @since 2.0.0
 */

function summary(metrics: MetricsInterface): string {
    const parts = ([ 'statements', 'branches', 'functions', 'lines' ] as const).map(metric =>
        `<span><strong>${ percent(metrics[metric]) }%</strong> ${ metric } ${ metrics[metric].covered }/${ metrics[metric].total }</span>`
    );

    return `<p class="summary">${ parts.join('') }</p>`;
}

/**
 * Renders the page of one source file.
 *
 * @param file - The file coverage
 * @param path - Its path relative to the project
 * @param metrics - Its metrics
 * @param levels - How deep the page sits below the index, for the link back
 * @returns The page
 *
 * @since 2.0.0
 */

function filePage(file: FileCoverageInterface, path: string, metrics: MetricsInterface, levels: number): string {
    let source: Array<string> = [];
    try {
        source = readFileSync(file.file, 'utf8').split(/\r?\n/);
    } catch {
        source = [ '(the source file could not be read)' ];
    }

    const lines = source.map((text, index) => {
        const count = file.lines.get(index + 1);
        const state = count === undefined ? '' : count > 0 ? 'hit' : 'miss';

        return `<tr class="${ state }"><td class="n">${ index + 1 }</td><td class="c">${ count === undefined ? '' : `${ count }×` }</td>`
            + `<td><pre>${ escapeXml(text) || ' ' }</pre></td></tr>`;
    });

    const back = `<a href="${ '../'.repeat(levels) }index.html">All files</a>`;

    return page(path, `<p>${ back } / ${ escapeXml(path) }</p>${ summary(metrics) }<table class="code">${ lines.join('') }</table>`);
}

/**
 * Wraps a body in a complete page.
 *
 * @param title - The page title
 * @param body - The body HTML
 * @returns The page
 *
 * @since 2.0.0
 */

function page(title: string, body: string): string {
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        + `<title>${ escapeXml(title) }</title><style>${ STYLE }</style></head><body>${ body }</body></html>\n`;
}

/**
 * Counts the folders of a relative path.
 *
 * @param path - The path
 * @returns The number of folders above the file
 *
 * @since 2.0.0
 */

function depth(path: string): number {
    return path.split('/').length - 1;
}

/**
 * Writes a page, creating its folder.
 *
 * @param file - The file path
 * @param content - The page
 *
 * @since 2.0.0
 */

function writePage(file: string, content: string): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
}
