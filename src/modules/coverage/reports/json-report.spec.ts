/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { forceInject } from '@remotex-labs/xinject';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { CollectorService } from '@coverage/services/collector.service';
import { istanbulFile, jsonReport } from '@coverage/reports/json.report';

/**
 * Tests
 */

const source = [
    'function f() {',
    '    if (x) {',
    '        return 1;',
    '    }',
    '    g();'
].join('\n');

const entry = (file: string): any => ({
    file,
    lines: new Map([[ 4, 2 ], [ 1, 1 ], [ 2, 0 ]]),
    functions: new Map([[ '1:1', { name: 'f', line: 1, column: 1, count: 1 }]]),
    branches: new Map([[ '2:5', { line: 2, column: 5, count: 0 }]])
});

let folder: string;
let file: string;

beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), 'xjet-json-'));
    file = join(folder, 'a.ts');
    writeFileSync(file, source);
});

afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
});

describe('jsonReport', () => {
    test('should key the Istanbul coverage of every file by its path', () => {
        const collector = forceInject(CollectorService, folder);
        collector.files.set(file, entry(file));

        expect(JSON.parse(jsonReport(collector))).toEqual({ [file]: istanbulFile(entry(file)) });
    });

    test('should write an empty object when nothing was collected', () => {
        expect(jsonReport(forceInject(CollectorService, folder))).toBe('{}');
    });
});

describe('istanbulFile', () => {
    test('should map each line, in order, to a statement spanning its code with 0-based columns', () => {
        const result = istanbulFile(entry(file));

        expect(result.path).toBe(file);
        expect(result.statementMap).toEqual({
            0: { start: { line: 1, column: 0 }, end: { line: 1, column: 14 } },
            1: { start: { line: 2, column: 4 }, end: { line: 2, column: 12 } },
            2: { start: { line: 4, column: 4 }, end: { line: 4, column: 5 } }
        });
        expect(result.s).toEqual({ 0: 1, 1: 0, 2: 2 });
    });

    test('should map each function from its 1-based column to a 0-based one', () => {
        const result = istanbulFile(entry(file));
        const loc = { start: { line: 1, column: 0 }, end: { line: 1, column: 14 } };

        expect(result.fnMap).toEqual({ 0: { name: 'f', decl: loc, loc, line: 1 } });
        expect(result.f).toEqual({ 0: 1 });
    });

    test('should map each branch to a single location with its count', () => {
        const result = istanbulFile(entry(file));
        const loc = { start: { line: 2, column: 4 }, end: { line: 2, column: 12 } };

        expect(result.branchMap).toEqual({ 0: { loc, type: 'branch', locations: [ loc ], line: 2 } });
        expect(result.b).toEqual({ 0: [ 0 ] });
    });

    test('should fall back to empty spans for a source it cannot read', () => {
        const missing = join(folder, 'missing.ts');
        const result = istanbulFile(entry(missing));

        expect(result.statementMap[0]).toEqual({ start: { line: 1, column: 0 }, end: { line: 1, column: 0 } });
        expect(result.fnMap[0].loc).toEqual({ start: { line: 1, column: 0 }, end: { line: 1, column: 0 } });
    });
});
