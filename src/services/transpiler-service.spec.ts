/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { forceInject, inject } from '@remotex-labs/xinject';
import { TranspilerService } from '@services/transpiler.service';
import { ConfigurationService } from '@services/configuration.service';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

// Built by concatenation, so xJet does not read this spec itself as one that mocks a module
const call = 'xJet' + '.mock';

describe('TranspilerService', () => {
    let folder: string;
    let service: TranspilerService;

    const write = (name: string, code: string): string => {
        const path = join(folder, name);
        writeFileSync(path, code);

        return path;
    };

    beforeEach(() => {
        xJet.restoreAllMocks();

        folder = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-transpiler-')));
        inject(ConfigurationService).set(DefaultConfiguration);
        xJet.spyOn(process, 'cwd').mockReturnValue(folder);
        service = forceInject(TranspilerService);
        xJet.restoreAllMocks();
    });

    afterEach(() => {
        inject(ConfigurationService).set(DefaultConfiguration);
        rmSync(folder, { recursive: true, force: true });
    });

    test('should keep its cache inside the node_modules of the working folder', () => {
        expect(service.cacheDir).toBe(join(folder, 'node_modules', '.cache', 'xjet'));
    });

    describe('build', () => {
        test('should bundle each spec into a CommonJS script in the cache, in the given order', async () => {
            write('helper.ts', 'export const value: number = 2;');
            const b = write('b.spec.ts', 'import { value } from \'./helper\';\nconsole.log(value);');
            const a = write('a.spec.ts', 'console.log(1);');
            const suites = await service.build([ b, a ]);

            expect(suites.map(suite => suite.source)).toEqual([ b, a ]);
            expect(suites.every(suite => suite.script.startsWith(join(service.cacheDir, 'suites')))).toBe(true);
            expect(suites.every(suite => existsSync(suite.script) && suite.error === undefined)).toBe(true);
            expect(suites[0].inputs.sort()).toEqual([ b, join(folder, 'helper.ts') ].sort());
            expect(readFileSync(suites[0].script, 'utf8')).toContain('value = 2');
        });

        test('should point import.meta at the globals the worker defines', async () => {
            const spec = write('a.spec.ts', 'console.log(import.meta.url, import.meta.dirname, import.meta.filename);');
            const [ suite ] = await service.build([ spec ]);

            expect(readFileSync(suite.script, 'utf8')).toContain('console.log(__xJetUrl, __dirname, __filename)');
        });

        test('should read the build options from the configuration', async () => {
            inject(ConfigurationService).set({ ...DefaultConfiguration, build: { ...DefaultConfiguration.build, define: { NAME: '"configured"' } } });
            const spec = write('a.spec.ts', 'declare const NAME: string;\nconsole.log(NAME);');
            const [ suite ] = await service.build([ spec ]);

            expect(readFileSync(suite.script, 'utf8')).toContain('"configured"');
        });

        test('should reuse the script of a spec whose files did not change', async () => {
            const spec = write('a.spec.ts', 'console.log(1);');
            const [ first ] = await service.build([ spec ]);
            writeFileSync(first.script, '// cached');
            const [ second ] = await service.build([ spec ]);

            expect(readFileSync(second.script, 'utf8')).toBe('// cached');
            expect(second.inputs).toEqual([ spec ]);
        });

        test('should rebuild a spec when a file it bundles changed', async () => {
            const spec = write('a.spec.ts', 'console.log(1);');
            const [ first ] = await service.build([ spec ]);
            writeFileSync(first.script, '// cached');
            write('a.spec.ts', 'console.log(2);');
            utimesSync(spec, new Date(), new Date(Date.now() + 5000));
            const [ second ] = await service.build([ spec ]);

            expect(readFileSync(second.script, 'utf8')).toContain('console.log(2)');
        });

        test('should rebuild every spec when the build options change', async () => {
            const spec = write('a.spec.ts', 'console.log(1);');
            const [ first ] = await service.build([ spec ]);
            writeFileSync(first.script, '// cached');
            inject(ConfigurationService).set({ ...DefaultConfiguration, build: { ...DefaultConfiguration.build, minify: true } });
            const [ second ] = await service.build([ spec ]);

            expect(readFileSync(second.script, 'utf8')).not.toBe('// cached');
        });

        test('should fail only the spec that does not build', async () => {
            const good = write('good.spec.ts', 'console.log(1);');
            const bad = write('bad.spec.ts', 'console.log(;');
            const [ ok, broken ] = await service.build([ good, bad ]);

            expect(ok.error).toBeUndefined();
            expect(existsSync(ok.script)).toBe(true);
            expect(broken.error?.name).toBe('BuildError');
            expect(broken.error?.message).toContain(`${ bad }:1:13:`);
            expect(broken.inputs).toEqual([ bad ]);
        });

        test('should swap the modules that a spec mocks by id in its own bundle only', async () => {
            write('dep.ts', 'export const value = 1;');
            const mocking = write('mocking.spec.ts', `import { value } from './dep';\n${ call }('./dep', () => ({ value: 2 }));\nconsole.log(value);`);
            const plain = write('plain.spec.ts', 'import { value } from \'./dep\';\nconsole.log(value);');
            const [ mocked, other ] = await service.build([ mocking, plain ]);

            expect(readFileSync(mocked.script, 'utf8')).toContain('__xJetModule("./dep"');
            expect(readFileSync(other.script, 'utf8')).not.toContain('__xJetModule');
        });
    });
});
