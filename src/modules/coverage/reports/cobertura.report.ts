/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';
import type { FileCoverageInterface, MetricInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { toPosix } from '@components/glob.component';
import { basename, dirname, relative } from 'node:path';
import { sumMetrics } from '@coverage/components/metric.component';
import { escapeXml, xmlAttributes } from '@components/xml.component';

/**
 * Renders the coverage as `cobertura-coverage.xml`, the format of Jest's `cobertura` reporter.
 *
 * @param collector - The collected coverage
 * @param cwd - The project folder, which the file names are relative to
 * @param now - The time of the report, in milliseconds
 * @returns The XML
 *
 * @remarks
 * GitLab and Azure DevOps read this format to show coverage on merge requests.
 * Each folder is a `package` and each file a `class`, with a `method` per function and a `line` per executable line;
 * a line with branches is marked `branch="true"` with its `condition-coverage`.
 *
 * @since 2.0.0
 */

export function coberturaReport(collector: CollectorService, cwd: string = process.cwd(), now: number = Date.now()): string {
    const packages = new Map<string, Array<FileCoverageInterface>>();
    for (const file of [ ...collector.files.values() ].sort((a, b) => a.file.localeCompare(b.file))) {
        const name = toPosix(relative(cwd, dirname(file.file))).replace(/\//g, '.') || 'main';
        packages.set(name, [ ...packages.get(name) ?? [], file ]);
    }

    const total = collector.metrics();
    const lines = [
        '<?xml version="1.0" ?>',
        '<!DOCTYPE coverage SYSTEM "http://cobertura.sourceforge.net/xml/coverage-04.dtd">',
        `<coverage${ xmlAttributes({
            'lines-valid': total.lines.total,
            'lines-covered': total.lines.covered,
            'line-rate': rate(total.lines),
            'branches-valid': total.branches.total,
            'branches-covered': total.branches.covered,
            'branch-rate': rate(total.branches),
            timestamp: now,
            complexity: 0,
            version: '0.1'
        }) }>`,
        '  <sources>',
        `    <source>${ escapeXml(cwd) }</source>`,
        '  </sources>',
        '  <packages>'
    ];

    for (const [ name, files ] of packages) {
        const metrics = sumMetrics(files.map(file => collector.metrics(file)));
        lines.push(`    <package${ xmlAttributes({ name, 'line-rate': rate(metrics.lines), 'branch-rate': rate(metrics.branches) }) }>`, '      <classes>');
        for (const file of files) lines.push(...classElement(file, collector, cwd));
        lines.push('      </classes>', '    </package>');
    }

    lines.push('  </packages>', '</coverage>');

    return `${ lines.join('\n') }\n`;
}

/**
 * Renders the `class` element of one source file.
 *
 * @param file - The file coverage
 * @param collector - The collected coverage
 * @param cwd - The project folder
 * @returns The lines of the element
 *
 * @since 2.0.0
 */

function classElement(file: FileCoverageInterface, collector: CollectorService, cwd: string): Array<string> {
    const metrics = collector.metrics(file);
    const branches = new Map<number, { covered: number; total: number }>();
    for (const branch of file.branches.values()) {
        const entry = branches.get(branch.line) ?? { covered: 0, total: 0 };
        entry.total++;
        if (branch.count > 0) entry.covered++;
        branches.set(branch.line, entry);
    }

    const out = [
        `        <class${ xmlAttributes({
            name: basename(file.file),
            filename: toPosix(relative(cwd, file.file)),
            'line-rate': rate(metrics.lines),
            'branch-rate': rate(metrics.branches)
        }) }>`,
        '          <methods>'
    ];

    for (const fn of file.functions.values()) {
        out.push(
            `            <method${ xmlAttributes({ name: fn.name, hits: fn.count, signature: '()V' }) }>`,
            `              <lines><line${ xmlAttributes({ number: fn.line, hits: fn.count }) }/></lines>`,
            '            </method>'
        );
    }

    out.push('          </methods>', '          <lines>');
    for (const [ number, hits ] of [ ...file.lines ].sort(([ a ], [ b ]) => a - b)) {
        const branch = branches.get(number);
        out.push(`            <line${ xmlAttributes(branch ? {
            number,
            hits,
            branch: 'true',
            'condition-coverage': `${ Math.round(branch.covered / branch.total * 100) }% (${ branch.covered }/${ branch.total })`
        } : { number, hits, branch: 'false' }) }/>`);
    }

    out.push('          </lines>', '        </class>');

    return out;
}

/**
 * Formats a metric as a rate between 0 and 1, `1` when there is nothing to cover.
 *
 * @param metric - The metric
 * @returns The rate, rounded to four places
 *
 * @since 2.0.0
 */

function rate(metric: MetricInterface): number {
    return metric.total ? Math.round(metric.covered / metric.total * 10000) / 10000 : 1;
}
