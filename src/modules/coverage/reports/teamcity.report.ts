/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';

/**
 * Renders the totals as TeamCity service messages, the format of Jest's `teamcity` reporter.
 *
 * @param collector - The collected coverage
 * @param name - The name of the message block
 * @returns The messages, one per line
 *
 * @remarks
 * TeamCity reads them from the build log and charts the covered and total statements, branches, functions, and lines.
 *
 * @since 2.0.0
 */

export function teamcityReport(collector: CollectorService, name: string = 'Code Coverage Summary'): string {
    const metrics = collector.metrics();
    const values: Array<[ string, number ]> = [
        [ 'CodeCoverageAbsSCovered', metrics.statements.covered ],
        [ 'CodeCoverageAbsSTotal', metrics.statements.total ],
        [ 'CodeCoverageAbsBCovered', metrics.branches.covered ],
        [ 'CodeCoverageAbsBTotal', metrics.branches.total ],
        [ 'CodeCoverageAbsMCovered', metrics.functions.covered ],
        [ 'CodeCoverageAbsMTotal', metrics.functions.total ],
        [ 'CodeCoverageAbsLCovered', metrics.lines.covered ],
        [ 'CodeCoverageAbsLTotal', metrics.lines.total ]
    ];

    return [
        `##teamcity[blockOpened name='${ name }']`,
        ...values.map(([ key, value ]) => `##teamcity[buildStatisticValue key='${ key }' value='${ value }']`),
        `##teamcity[blockClosed name='${ name }']`
    ].join('\n');
}
