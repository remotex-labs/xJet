/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toPosix } from '@components/glob.component';
import { discover } from '@providers/specs.provider';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

const files = [
    'src/a.spec.ts',
    'src/b.spec.ts',
    'src/helper.ts',
    'src/nested/c.spec.ts',
    'src/nested/deep/d.test.ts',
    'lib/e.spec.ts',
    'node_modules/pkg/f.spec.ts',
    'dist/g.spec.ts'
];

describe('discover', () => {
    let cwd: string;
    const specs = [ '**/*.spec.ts', '**/*.test.ts' ];
    const exclude = [ /(^|\/)node_modules(\/|$)/, 'dist' ];
    const rel = (paths: Array<string>): Array<string> => paths.map(path => toPosix(path.slice(cwd.length + 1)));

    beforeEach(() => {
        cwd = mkdtempSync(join(tmpdir(), 'xjet-discover-'));
        for (const file of files) {
            const path = join(cwd, file);
            mkdirSync(join(path, '..'), { recursive: true });
            writeFileSync(path, '');
        }
    });

    afterEach(() => {
        rmSync(cwd, { recursive: true, force: true });
    });

    test('should find every spec outside the excluded folders, sorted', () => {
        const found = discover(cwd, specs, exclude, []);

        expect(rel(found)).toEqual([
            'lib/e.spec.ts',
            'src/a.spec.ts',
            'src/b.spec.ts',
            'src/nested/c.spec.ts',
            'src/nested/deep/d.test.ts'
        ]);
    });

    test('should return absolute paths', () => {
        const found = discover(cwd, specs, exclude, []);

        expect(found[0]).toBe(join(cwd, 'lib/e.spec.ts'));
    });

    test('should take an existing file even when it does not match the spec patterns', () => {
        const found = discover(cwd, specs, exclude, [ 'src/helper.ts' ]);

        expect(rel(found)).toEqual([ 'src/helper.ts' ]);
    });

    test('should narrow the run to the specs inside a folder', () => {
        const found = discover(cwd, specs, exclude, [ 'src/nested' ]);

        expect(rel(found)).toEqual([ 'src/nested/c.spec.ts', 'src/nested/deep/d.test.ts' ]);
    });

    test('should narrow the run to the specs that match a glob', () => {
        const found = discover(cwd, specs, exclude, [ '**/*.test.ts' ]);

        expect(rel(found)).toEqual([ 'src/nested/deep/d.test.ts' ]);
    });

    test('should drop duplicates when several suite entries pick the same spec', () => {
        const found = discover(cwd, specs, exclude, [ 'src/a.spec.ts', 'src', 'src/*.spec.ts' ]);

        expect(rel(found)).toEqual([ 'src/a.spec.ts', 'src/b.spec.ts', 'src/nested/c.spec.ts', 'src/nested/deep/d.test.ts' ]);
    });

    test('should not find specs inside an excluded folder even when a suite names it', () => {
        const found = discover(cwd, specs, exclude, [ 'dist' ]);

        expect(found).toEqual([]);
    });

    test('should return nothing when a suite matches no spec', () => {
        expect(discover(cwd, specs, exclude, [ 'missing/**' ])).toEqual([]);
    });
});
