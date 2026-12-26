/**
 * Imports
 */

import { tmpdir } from 'os';
import { join } from 'path';
import { mkdtempSync, writeFileSync } from 'fs';
import { buildSpecs } from '@services/transpiler.service';

/**
 * Tests
 */

const root = mkdtempSync(join(tmpdir(), 'xjet-build-'));
const spec = (name: string, source: string): string => {
    writeFileSync(join(root, name), source);

    return join(root, name);
};

const meta = spec('meta.spec.ts', 'const a: number = 1;\nexport const url = import.meta.url + a;');
const plain = spec('plain.spec.ts', 'export const b = 2;');
const broken = spec('broken.spec.ts', 'export const = ;');

describe('buildSpecs', () => {
    test('should bundle each spec as CommonJS by default, with import.meta read from the runtime', async () => {
        const [ built ] = await buildSpecs([ meta ]);

        expect(built.code).toContain('module.exports');
        expect(built.code).toContain('__xJetUrl');
        expect(JSON.parse(built.map).sources).toEqual([ 'meta.spec.ts' ].map(name => expect.stringContaining(name)));
    });

    test('should keep import.meta when the build asks for esm', async () => {
        const [ built ] = await buildSpecs([ meta ], { format: 'esm' });

        expect(built.code).toContain('import.meta.url');
        expect(built.code).not.toContain('module.exports');
    });

    test('should fail only the spec that does not build, and keep the order', async () => {
        const built = await buildSpecs([ plain, broken, meta ]);

        expect(built.map(({ path, error }) => [ path, error !== undefined ])).toEqual([[ plain, false ], [ broken, true ], [ meta, false ]]);
        expect(built[1]).toMatchObject({ code: '', map: '' });
        expect(built[0].code).toContain('b = 2');
    });
});
