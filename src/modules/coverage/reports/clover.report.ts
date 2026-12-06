/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';
import type { FileCoverageInterface, MetricsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { toPosix } from '@components/glob.component';
import { basename, dirname, relative } from 'node:path';
import { xmlAttributes } from '@components/xml.component';

/**
 * Renders the coverage as `clover.xml`, the format of Jest's `clover` reporter.
 *
 * @param collector - The collected coverage
 * @param cwd - The project folder, which names the packages
 * @param now - The time of the report, in milliseconds
 * @returns The XML
 *
 * @remarks
 * Files sit in one `package` per folder, named with dots as Istanbul names them, such as `src.services`;
 * files at the project root sit directly in the project.
 * Each executable line is a `stmt` line, and a line with branches is a `cond` line
 * whose `truecount` and `falsecount` are its covered and uncovered branches.
 *
 * @since 2.0.0
 */

export function cloverReport(collector: CollectorService, cwd: string = process.cwd(), now: number = Date.now()): string {
    const packages = new Map<string, Array<FileCoverageInterface>>();
    for (const file of [ ...collector.files.values() ].sort((a, b) => a.file.localeCompare(b.file))) {
        const name = toPosix(relative(cwd, dirname(file.file))).replace(/\//g, '.');
        packages.set(name, [ ...packages.get(name) ?? [], file ]);
    }

    const total = collector.metrics();
    const lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<coverage${ xmlAttributes({ generated: now, clover: '3.2.0' }) }>`,
        `  <project${ xmlAttributes({ timestamp: now, name: 'All files' }) }>`,
        `    <metrics${ metrics(total) }${ xmlAttributes({
            elements: total.statements.total + total.branches.total + total.functions.total,
            coveredelements: total.statements.covered + total.branches.covered + total.functions.covered,
            complexity: 0,
            loc: total.lines.total,
            ncloc: total.lines.total,
            packages: packages.size,
            files: collector.files.size,
            classes: collector.files.size
        }) }/>`
    ];

    for (const [ name, files ] of packages) {
        const indent = name ? '      ' : '    ';
        if (name) {
            const merged = files.reduce<MetricsInterface | undefined>((sum, file) => add(sum, collector.metrics(file)), undefined)!;
            lines.push(`    <package${ xmlAttributes({ name }) }>`, `      <metrics${ metrics(merged) }/>`);
        }

        for (const file of files) lines.push(...fileElement(file, collector.metrics(file), indent));
        if (name) lines.push('    </package>');
    }

    lines.push('  </project>', '</coverage>');

    return `${ lines.join('\n') }\n`;
}

/**
 * Renders the `file` element of one source.
 *
 * @param file - The file coverage
 * @param fileMetrics - Its metrics
 * @param indent - The indentation of the element
 * @returns The lines of the element
 *
 * @since 2.0.0
 */

function fileElement(file: FileCoverageInterface, fileMetrics: MetricsInterface, indent: string): Array<string> {
    const branches = new Map<number, { covered: number; total: number }>();
    for (const branch of file.branches.values()) {
        const entry = branches.get(branch.line) ?? { covered: 0, total: 0 };
        entry.total++;
        if (branch.count > 0) entry.covered++;
        branches.set(branch.line, entry);
    }

    const lines = [ `${ indent }<file${ xmlAttributes({ name: basename(file.file), path: file.file }) }>`, `${ indent }  <metrics${ metrics(fileMetrics) }/>` ];
    for (const [ num, count ] of [ ...file.lines ].sort(([ a ], [ b ]) => a - b)) {
        const branch = branches.get(num);
        const attributes = branch
            ? { num, count, type: 'cond', truecount: branch.covered, falsecount: branch.total - branch.covered }
            : { num, count, type: 'stmt' };

        lines.push(`${ indent }  <line${ xmlAttributes(attributes) }/>`);
    }

    lines.push(`${ indent }</file>`);

    return lines;
}

/**
 * Renders the attributes of a `metrics` element.
 *
 * @param values - The metrics
 * @returns The attributes
 *
 * @since 2.0.0
 */

function metrics(values: MetricsInterface): string {
    return xmlAttributes({
        statements: values.statements.total,
        coveredstatements: values.statements.covered,
        conditionals: values.branches.total,
        coveredconditionals: values.branches.covered,
        methods: values.functions.total,
        coveredmethods: values.functions.covered
    });
}

/**
 * Adds two sets of metrics.
 *
 * @param sum - The sum so far, `undefined` for none
 * @param values - The metrics to add
 * @returns The new sum
 *
 * @since 2.0.0
 */

function add(sum: MetricsInterface | undefined, values: MetricsInterface): MetricsInterface {
    if (!sum) return structuredClone(values);
    for (const name of Object.keys(values) as Array<keyof MetricsInterface>) {
        sum[name].covered += values[name].covered;
        sum[name].total += values[name].total;
    }

    return sum;
}
