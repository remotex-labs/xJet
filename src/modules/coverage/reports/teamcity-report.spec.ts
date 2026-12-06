/**
 * Imports
 */

import { forceInject } from '@remotex-labs/xinject';
import { teamcityReport } from '@coverage/reports/teamcity.report';
import { CollectorService } from '@coverage/services/collector.service';

/**
 * Tests
 */

const file = '/project/src/a.ts';

const collector = (): CollectorService => {
    const result = forceInject(CollectorService, '/project');
    result.files.set(file, {
        file,
        lines: new Map([[ 1, 1 ], [ 2, 0 ], [ 3, 0 ], [ 4, 2 ], [ 5, 0 ]]),
        functions: new Map([[ '1:1', { name: 'f', line: 1, column: 1, count: 1 }], [ '4:1', { name: 'g', line: 4, column: 1, count: 0 }]]),
        branches: new Map([[ '2:3', { line: 2, column: 3, count: 0 }], [ '4:3', { line: 4, column: 3, count: 3 }]])
    });

    return result;
};

describe('teamcityReport', () => {
    test('should write the covered and total counts of every metric inside a named block', () => {
        expect(teamcityReport(collector()).split('\n')).toEqual([
            '##teamcity[blockOpened name=\'Code Coverage Summary\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsSCovered\' value=\'2\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsSTotal\' value=\'5\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsBCovered\' value=\'1\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsBTotal\' value=\'2\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsMCovered\' value=\'1\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsMTotal\' value=\'2\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsLCovered\' value=\'2\']',
            '##teamcity[buildStatisticValue key=\'CodeCoverageAbsLTotal\' value=\'5\']',
            '##teamcity[blockClosed name=\'Code Coverage Summary\']'
        ]);
    });

    test('should name the block as given', () => {
        const lines = teamcityReport(collector(), 'Unit').split('\n');

        expect(lines[0]).toBe('##teamcity[blockOpened name=\'Unit\']');
        expect(lines[lines.length - 1]).toBe('##teamcity[blockClosed name=\'Unit\']');
    });

    test('should report zero counts for an empty run', () => {
        const values = teamcityReport(forceInject(CollectorService, '/project')).split('\n').slice(1, -1);

        expect(values).toHaveLength(8);
        expect(values.every(line => line.endsWith('value=\'0\']'))).toBe(true);
    });
});
