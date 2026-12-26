/**
 * Imports
 */

import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { specsProvider } from '@providers/specs.provider';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { toPattern } from '@argv/components/coerce.component';

/**
 * Tests
 */

const root = mkdtempSync(join(tmpdir(), 'xjet-specs-'));
const files = [ '**/*.spec.ts' ];

for (const path of [ 'src/b.spec.ts', 'src/a.spec.ts', 'src/a.ts', 'test/c.spec.ts', 'node_modules/x/d.spec.ts', '.cache/e.spec.ts' ]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), '');
}

describe('specsProvider', () => {
    test('should find every spec sorted, and leave out node_modules and dot folders', () => {
        expect(specsProvider(files, undefined, root)).toEqual([ join(root, 'src/a.spec.ts'), join(root, 'src/b.spec.ts'), join(root, 'test/c.spec.ts') ]);
    });

    test('should keep only the specs that match the typed paths', () => {
        expect(specsProvider(files, toPattern([ 'test', 'src/b*' ], root), root)).toEqual([ join(root, 'src/b.spec.ts'), join(root, 'test/c.spec.ts') ]);
    });

    test('should leave out the files that an excluding glob names', () => {
        expect(specsProvider([ '**/*.spec.ts', '!src/**' ], undefined, root)).toEqual([ join(root, 'test/c.spec.ts') ]);
    });
});
