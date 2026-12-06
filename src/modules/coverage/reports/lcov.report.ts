/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';

/**
 * Renders the coverage as LCOV, the format that Codecov, Coveralls, and editor plugins read.
 *
 * @param collector - The collected coverage
 * @returns The `lcov.info` content
 *
 * @since 2.0.0
 */

export function lcovReport(collector: CollectorService): string {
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
