/**
 * Imports
 */

import { forceInject } from '@remotex-labs/xinject';
import { CollectorService } from '@coverage/services/collector.service';
import { jsonSummaryReport } from '@coverage/reports/json-summary.report';

/**
 * Tests
 */

const file = '/outside/project/src/a.ts';

const collector = (): CollectorService => {
    const result = forceInject(CollectorService, '/outside/project');
    result.files.set(file, {
        file,
        lines: new Map([[ 1, 1 ], [ 2, 0 ], [ 3, 0 ], [ 4, 2 ], [ 5, 0 ]]),
        functions: new Map([[ '1:1', { name: 'f', line: 1, column: 1, count: 1 }], [ '4:1', { name: 'g', line: 4, column: 1, count: 0 }]]),
        branches: new Map([[ '2:3', { line: 2, column: 3, count: 0 }], [ '4:3', { line: 4, column: 3, count: 3 }]])
    });

    return result;
};

describe('jsonSummaryReport', () => {
    const summary = {
        lines: { total: 5, covered: 2, skipped: 0, pct: 40 },
        statements: { total: 5, covered: 2, skipped: 0, pct: 40 },
        functions: { total: 2, covered: 1, skipped: 0, pct: 50 },
        branches: { total: 2, covered: 1, skipped: 0, pct: 50 }
    };

    test('should write the total and every file in the Istanbul summary shape', () => {
        expect(JSON.parse(jsonSummaryReport(collector()))).toEqual({ total: summary, [file]: summary });
    });

    test('should report a full total when nothing was collected', () => {
        const report = JSON.parse(jsonSummaryReport(forceInject(CollectorService, '/')));

        expect(Object.keys(report)).toEqual([ 'total' ]);
        expect(report.total.lines).toEqual({ total: 0, covered: 0, skipped: 0, pct: 100 });
    });
});
