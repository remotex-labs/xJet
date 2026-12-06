/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strip } from '@remotex-labs/xansi';
import { CoverageCollector } from '@coverage/coverage';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { jsonReport, lcovReport, textReport, writeCoverage } from '@coverage/report';

/**
 * Tests
 */

const file = '/outside/project/src/a.ts';

const options = (overrides: object = {}): any => ({
    enabled: true, include: [ '**' ], exclude: [], reporters: [], directory: 'coverage', ...overrides
});

function collector(): CoverageCollector {
    const result = new CoverageCollector(options(), '/outside/project');
    result.files.set(file, {
        file,
        lines: new Map([[ 1, 1 ], [ 2, 0 ], [ 3, 0 ], [ 4, 2 ], [ 5, 0 ]]),
        functions: new Map([[ '1:1', { name: 'f', line: 1, count: 1 }], [ '4:1', { name: 'g', line: 4, count: 0 }]]),
        branches: new Map([[ '2:3', { line: 2, count: 0 }], [ '4:3', { line: 4, count: 3 }]])
    });

    return result;
}

describe('textReport', () => {
    test('should print a row per file with its percentages and uncovered lines, and a total row', () => {
        const lines = strip(textReport(collector())).split('\n');

        expect(lines[0]).toMatch(/^File\s+│\s+% Lines │\s+% Funcs │\s+% Branch │ Uncovered lines$/);
        expect(lines[2]).toMatch(new RegExp(`^${ file }\\s+│\\s+40\\.00 │\\s+50\\.00 │\\s+50\\.00 │ 2-3, 5$`));
        expect(lines[4]).toMatch(/^All files\s+│\s+40\.00 │\s+50\.00 │\s+50\.00 │ $/);
        expect(lines).toHaveLength(5);
    });

    test('should report 100 percent when there is nothing to cover', () => {
        const text = strip(textReport(new CoverageCollector(options(), '/')));

        expect(text).toContain('All files │   100.00 │   100.00 │   100.00 │');
    });

    test('should cut a long list of uncovered lines', () => {
        const result = new CoverageCollector(options(), '/');
        result.files.set(file, {
            file,
            functions: new Map(),
            branches: new Map(),
            lines: new Map(Array.from({ length: 40 }, (_, index) => [ index * 2 + 1, 0 ]))
        });
        const row = strip(textReport(result)).split('\n')[2];
        const uncovered = row.slice(row.lastIndexOf('│ ') + 2);

        expect(uncovered).toHaveLength(40);
        expect(uncovered.endsWith('…')).toBe(true);
        expect(uncovered.startsWith('1, 3, 5')).toBe(true);
    });
});

describe('lcovReport', () => {
    test('should write one LCOV record per file', () => {
        expect(lcovReport(collector())).toBe([
            'TN:',
            `SF:${ file }`,
            'FN:1,f',
            'FN:4,g',
            'FNDA:1,f',
            'FNDA:0,g',
            'FNF:2',
            'FNH:1',
            'BRDA:2,0,0,0',
            'BRDA:4,1,1,3',
            'BRF:2',
            'BRH:1',
            'DA:1,1',
            'DA:2,0',
            'DA:3,0',
            'DA:4,2',
            'DA:5,0',
            'LF:5',
            'LH:2',
            'end_of_record',
            ''
        ].join('\n'));
    });
});

describe('jsonReport', () => {
    test('should write the total and, per file, the metrics and every count', () => {
        const report = JSON.parse(jsonReport(collector()));

        expect(report.total).toEqual({
            lines: { covered: 2, total: 5 }, functions: { covered: 1, total: 2 }, branches: { covered: 1, total: 2 }
        });
        expect(report.files[file]).toEqual({
            lines: { 1: 1, 2: 0, 3: 0, 4: 2, 5: 0 },
            functions: [{ name: 'f', line: 1, count: 1 }, { name: 'g', line: 4, count: 0 }],
            branches: [{ line: 2, count: 0 }, { line: 4, count: 3 }]
        });
    });
});

describe('writeCoverage', () => {
    let folder: string;

    beforeEach(() => {
        folder = mkdtempSync(join(tmpdir(), 'xjet-report-'));
    });

    afterEach(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    test('should write the text report and the lcov and json files', () => {
        const write = xJet.fn();
        const directory = join(folder, 'out');
        const failures = writeCoverage(collector(), options({ reporters: [ 'text', 'lcov', 'json' ], directory }), write);

        expect(failures).toEqual([]);
        expect(write).toHaveBeenCalledTimes(1);
        expect(strip(<string> write.mock.calls[0][0])).toContain('All files');
        expect(readFileSync(join(directory, 'lcov.info'), 'utf8')).toBe(lcovReport(collector()));
        expect(readFileSync(join(directory, 'coverage.json'), 'utf8')).toBe(jsonReport(collector()));
    });

    test('should not create the folder for the text report alone', () => {
        const directory = join(folder, 'out');
        writeCoverage(collector(), options({ reporters: [ 'text' ], directory }), () => undefined);

        expect(existsSync(directory)).toBe(false);
    });

    test('should return a message for every threshold that is not met', () => {
        const failures = writeCoverage(collector(), options({ directory: folder, thresholds: { lines: 50, functions: 50, branches: 60 } }), () => undefined);

        expect(failures).toEqual([
            'Coverage for lines (40%) is below the threshold of 50%.',
            'Coverage for branches (50%) is below the threshold of 60%.'
        ]);
    });
});
