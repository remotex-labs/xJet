/**
 * Imports
 */

import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { mockedModules, mockPlugin } from '@components/mock-plugin.component';

/**
 * Tests
 */

// Built by concatenation, so xJet does not read this spec itself as one that mocks these modules
const call = 'xJet' + '.mock';

let folder: string;

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'xjet-mock-plugin-'));
});

afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
});

describe('mockedModules', () => {
    test('should find every module id a spec mocks, once each, in order', () => {
        const spec = join(folder, 'a.spec.ts');
        writeFileSync(spec, [
            `${ call }('./config', actual => actual);`,
            `${ call }( "fs", () => ({}));`,
            `${ call }(\`node:path\`, () => ({}));`,
            `${ call }('./config', () => ({}));`
        ].join('\n'));

        expect(mockedModules(spec)).toEqual([ './config', 'fs', 'node:path' ]);
    });

    test('should leave out mocks of an imported binding', () => {
        const spec = join(folder, 'a.spec.ts');
        writeFileSync(spec, `${ call }(readFileSync).mockReturnValue('x');\n${ call }(Service, () => ({}));`);

        expect(mockedModules(spec)).toEqual([]);
    });
});

describe('mockPlugin', () => {
    const bundle = async (ids: Array<string>): Promise<string> => {
        const spec = join(folder, 'a.spec.ts');
        writeFileSync(join(folder, 'dep.ts'), 'export const value = 1;');
        writeFileSync(join(folder, 'other.ts'), 'import { value } from \'./dep\'; export const twice = value * 2;');
        writeFileSync(spec, 'import { twice } from \'./other\'; import { value } from \'./dep\'; console.log(twice, value);');

        const result = await build({
            entryPoints: [ spec ], bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent', plugins: [ mockPlugin(spec, ids) ]
        });

        return result.outputFiles[0].text;
    };

    test('should name itself xjet-mock', () => {
        expect(mockPlugin('/a.spec.ts', []).name).toBe('xjet-mock');
    });

    test('should load a stub that hands the real module to __xJetModule under its spec id', async () => {
        const text = await bundle([ './dep' ]);

        expect(text).toContain('module2.exports = __xJetModule("./dep", (init_dep(), __toCommonJS(dep_exports)));');
        expect(text).toContain('value = 1');
    });

    test('should swap the module for every importer, not only the spec', async () => {
        const text = await bundle([ './dep' ]);

        expect(text.match(/__xJetModule\(/g)).toHaveLength(1);
        expect(text.match(/__toESM\(require_dep\(\)\)/g)).toHaveLength(2);
    });

    test('should leave the bundle untouched without mocked ids', async () => {
        expect(await bundle([])).not.toContain('__xJetModule');
    });

    test('should ignore an id that does not resolve', async () => {
        expect(await bundle([ './missing' ])).not.toContain('__xJetModule');
    });

    test('should swap a Node.js built-in module', async () => {
        const spec = join(folder, 'b.spec.ts');
        writeFileSync(spec, 'import { readFileSync } from \'node:fs\'; console.log(readFileSync);');
        const result = await build({
            entryPoints: [ spec ], bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent', plugins: [ mockPlugin(spec, [ 'node:fs' ]) ]
        });

        expect(result.outputFiles[0].text).toContain('__xJetModule("node:fs", require("node:fs"))');
    });
});
