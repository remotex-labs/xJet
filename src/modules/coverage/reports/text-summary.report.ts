/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';

/**
 * Imports
 */

import { color } from '@coverage/reports/text.report';
import { percent } from '@coverage/components/metric.component';

/**
 * Renders the totals of the run in four lines, as Jest's `text-summary` reporter does.
 *
 * @param collector - The collected coverage
 * @returns The summary block
 *
 * @example
 * ```text
 * =============================== Coverage summary ===============================
 * Statements   : 87.5% ( 7/8 )
 * Branches     : 50% ( 1/2 )
 * Functions    : 100% ( 2/2 )
 * Lines        : 87.5% ( 7/8 )
 * ================================================================================
 * ```
 *
 * @since 2.0.0
 */

export function textSummaryReport(collector: CollectorService): string {
    const metrics = collector.metrics();
    const rows = ([ 'statements', 'branches', 'functions', 'lines' ] as const).map(name => {
        const value = percent(metrics[name]);
        const label = `${ name[0].toUpperCase() }${ name.slice(1) }`.padEnd(13);

        return color(value, `${ label }: ${ value }% ( ${ metrics[name].covered }/${ metrics[name].total } )`);
    });

    return [ ' Coverage summary '.padStart(49, '=').padEnd(80, '='), ...rows, '='.repeat(80) ].join('\n');
}
