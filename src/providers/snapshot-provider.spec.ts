/**
 * Imports
 */

import { tmpdir } from 'os';
import { join } from 'path';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { readSnapshots, snapshotFile, writeInlineSnapshots, writeSnapshots } from '@providers/snapshot.provider';

/**
 * Tests
 */

describe('snapshotFile', () => {
    test('should name the file in __snapshots__ next to the spec', () => {
        expect(snapshotFile('/app/src/a.spec.ts')).toBe('/app/src/__snapshots__/a.spec.ts.snap');
    });
});

describe('writeSnapshots', () => {
    test('should merge the entries into the file with sorted keys, and tell new keys from rewritten ones', () => {
        const file = join(mkdtempSync(join(tmpdir(), 'xjet-snap-')), '__snapshots__', 'a.spec.ts.snap');
        writeSnapshots(file, [{ key: 'b 1', value: '1' }]);
        const counts = writeSnapshots(file, [{ key: 'b 1', value: '2' }, { key: 'a 1', value: '"x"' }]);

        expect(counts).toEqual({ written: [ 'a 1' ], updated: [ 'b 1' ] });
        expect(readSnapshots(file)).toEqual({ 'a 1': '"x"', 'b 1': '2' });
        expect(Object.keys(JSON.parse(readFileSync(file, 'utf8')))).toEqual([ 'a 1', 'b 1' ]);
    });

    test('should read nothing from a file that does not exist', () => {
        expect(readSnapshots('/nowhere/a.spec.ts.snap')).toEqual({});
    });
});

describe('writeInlineSnapshots', () => {
    test('should write each snapshot into its call, a line inline and a block indented under the call', () => {
        const file = join(mkdtempSync(join(tmpdir(), 'xjet-inline-')), 'a.spec.ts');
        writeFileSync(file, 'test(\'a\', () => {\n    expect(1).toMatchInlineSnapshot();\n    expect(o).toMatchInlineSnapshot(`old`);\n});\n');

        const count = writeInlineSnapshots([
            { file, line: 2, column: 15, value: '1' },
            { file, line: 3, column: 15, value: 'Object {\n  a: `b`\n}' }
        ]);

        expect(count).toBe(2);
        expect(readFileSync(file, 'utf8')).toBe(
            'test(\'a\', () => {\n    expect(1).toMatchInlineSnapshot(`1`);\n'
            + '    expect(o).toMatchInlineSnapshot(`\n        Object {\n          a: \\`b\\`\n        }\n    `);\n});\n'
        );
    });
});
