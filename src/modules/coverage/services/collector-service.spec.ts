/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { SourceMapper } from '@providers/stack.provider';
import { forceInject, inject } from '@remotex-labs/xinject';
import { ConfigurationService } from '@services/configuration.service';
import { CollectorService } from '@coverage/services/collector.service';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

// The installed esbuild, since a bundled copy of its API cannot find its binary
const esbuild = createRequire(__filename)('esbuild');

const source = [
    'export function used(flag: boolean): number {',
    '    if (flag) {',
    '        return 1;',
    '    }',
    '    return 2;',
    '}',
    '',
    'export function unused(): number {',
    '    return 3;',
    '}',
    ''
].join('\n');

const create = (cwd: string, overrides: object = {}): CollectorService => {
    inject(ConfigurationService).set({
        ...DefaultConfiguration,
        coverage: { enabled: true, include: [ '**' ], exclude: [ '**/*.spec.ts' ], reporters: [ 'text' ], directory: 'coverage', ...overrides }
    });

    return forceInject(CollectorService, cwd);
};

describe('CollectorService', () => {
    let folder: string;
    let src: string;
    let script: string;
    let raw: Array<unknown>;

    beforeAll(() => {
        folder = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-coverage-')));
        mkdirSync(join(folder, 'src'));
        src = join(folder, 'src', 'math.ts');
        script = join(folder, 'out.js');
        writeFileSync(src, source);
        esbuild.buildSync({ entryPoints: [ src ], outfile: script, bundle: true, format: 'cjs', sourcemap: 'external', logLevel: 'silent' });

        const code = readFileSync(script, 'utf8');
        const usedStart = code.indexOf('function used');
        const unusedStart = code.indexOf('function unused');
        const blockStart = code.indexOf('{', code.indexOf('if (flag)'));
        const blockEnd = code.indexOf('}', blockStart) + 1;

        raw = [
            { functionName: '', isBlockCoverage: false, ranges: [{ startOffset: 0, endOffset: code.length, count: 1 }] },
            {
                functionName: 'used',
                isBlockCoverage: true,
                ranges: [
                    { startOffset: usedStart, endOffset: unusedStart, count: 1 },
                    { startOffset: blockStart, endOffset: blockEnd, count: 0 }
                ]
            },
            { functionName: 'unused', isBlockCoverage: false, ranges: [{ startOffset: unusedStart, endOffset: code.indexOf('}', unusedStart) + 1, count: 0 }] }
        ];
    });

    afterAll(() => {
        inject(ConfigurationService).set(DefaultConfiguration);
        rmSync(folder, { recursive: true, force: true });
    });

    describe('add', () => {
        test('should count a line by the innermost range around its code', () => {
            const collector = create(folder);
            collector.add(raw, new SourceMapper(script, false));
            const { lines } = collector.files.get(src)!;

            expect(lines.get(1)).toBe(1);
            expect(lines.get(2)).toBe(1);
            expect(lines.get(3)).toBe(0);
            expect(lines.get(5)).toBe(1);
            expect(lines.get(9)).toBe(0);
            expect(lines.has(7)).toBe(false);
        });

        test('should record each named function with its source line and count', () => {
            const collector = create(folder);
            collector.add(raw, new SourceMapper(script, false));
            const functions = [ ...collector.files.get(src)!.functions.values() ];

            expect(functions).toEqual([
                { name: 'used', line: 1, column: 8, count: 1 },
                { name: 'unused', line: 8, column: 8, count: 0 }
            ]);
        });

        test('should record the inner ranges of a block-covered function as branches', () => {
            const collector = create(folder);
            collector.add(raw, new SourceMapper(script, false));

            expect([ ...collector.files.get(src)!.branches.values() ]).toEqual([{ line: 2, column: expect.any(Number), count: 0 }]);
        });

        test('should add the counts of the same source from several suites', () => {
            const collector = create(folder);
            collector.add(raw, new SourceMapper(script, false));
            collector.add(raw, new SourceMapper(script, false));
            const entry = collector.files.get(src)!;

            expect(entry.lines.get(2)).toBe(2);
            expect(entry.lines.get(3)).toBe(0);
            expect([ ...entry.functions.values() ].map(fn => fn.count)).toEqual([ 2, 0 ]);
        });

        test('should leave out sources that exclude matches', () => {
            const collector = create(folder, { exclude: [ 'src/math.ts' ] });
            collector.add(raw, new SourceMapper(script, false));

            expect(collector.files.size).toBe(0);
        });

        test('should leave out sources that include does not match', () => {
            const collector = create(folder, { include: [ 'lib/**' ] });
            collector.add(raw, new SourceMapper(script, false));

            expect(collector.files.size).toBe(0);
        });

        test('should leave out sources outside the project folder', () => {
            const collector = create(join(folder, 'elsewhere'));
            collector.add(raw, new SourceMapper(script, false));

            expect(collector.files.size).toBe(0);
        });

        test('should read nothing for a script without a source map', () => {
            const bare = join(folder, 'bare.js');
            writeFileSync(bare, 'void 0;\n');
            const collector = create(folder);
            collector.add(raw, new SourceMapper(bare, false));

            expect(collector.files.size).toBe(0);
        });

        test('should map nested ranges through any mapper that hands segments', () => {
            const fake = join(folder, 'fake.js');
            writeFileSync(fake, 'aaaa\nbbbb\ncccc\n');
            const file = join(folder, 'src', 'fake.ts');
            const mapper = <any> {
                script: fake,
                segments: (each: (...args: Array<unknown>) => void): void => {
                    each(0, 0, file, 1, 1);
                    each(1, 0, file, 2, 1);
                    each(1, 2, file, 2, 3);
                    each(2, 0, file, 3, 1);
                }
            };
            const collector = create(folder);
            collector.add([{ functionName: '', isBlockCoverage: true, ranges: [{ startOffset: 0, endOffset: 15, count: 1 }, { startOffset: 5, endOffset: 7, count: 0 }] }], mapper);

            expect([ ...collector.files.get(file)!.lines ]).toEqual([[ 1, 1 ], [ 2, 1 ], [ 3, 1 ]]);
            expect([ ...collector.files.get(file)!.functions.values() ]).toEqual([]);
            expect([ ...collector.files.get(file)!.branches.values() ]).toEqual([{ line: 2, column: 1, count: 0 }]);
        });
        test('should skip the module wrappers and export getters that esbuild writes', () => {
            const fake = join(folder, 'wrapped.js');
            writeFileSync(fake, 'aaaa\n() => used\ncccc\n');
            const file = join(folder, 'src', 'wrapped.ts');
            const mapper = <any> {
                script: fake,
                segments: (each: (...args: Array<unknown>) => void): void => {
                    each(0, 0, file, 1, 1);
                    each(1, 0, file, 2, 1);
                    each(2, 0, file, 3, 1);
                }
            };
            const collector = create(folder);
            collector.add([
                { functionName: 'src/wrapped.ts', isBlockCoverage: false, ranges: [{ startOffset: 0, endOffset: 15, count: 1 }] },
                { functionName: 'used', isBlockCoverage: false, ranges: [{ startOffset: 5, endOffset: 15, count: 1 }] },
                { functionName: 'real', isBlockCoverage: false, ranges: [{ startOffset: 16, endOffset: 20, count: 2 }] }
            ], mapper);

            expect([ ...collector.files.get(file)!.functions.values() ]).toEqual([{ name: 'real', line: 3, column: 1, count: 2 }]);
        });

        test('should name an anonymous function that is not the script itself', () => {
            const fake = join(folder, 'anonymous.js');
            writeFileSync(fake, 'aaaa\nbbbb\n');
            const file = join(folder, 'src', 'anonymous.ts');
            const mapper = <any> {
                script: fake,
                segments: (each: (...args: Array<unknown>) => void): void => {
                    each(0, 0, file, 1, 1);
                    each(1, 0, file, 2, 5);
                }
            };
            const collector = create(folder);
            collector.add([{ functionName: '', isBlockCoverage: false, ranges: [{ startOffset: 5, endOffset: 9, count: 0 }] }], mapper);

            expect([ ...collector.files.get(file)!.functions.values() ]).toEqual([{ name: '(anonymous)', line: 2, column: 5, count: 0 }]);
        });
    });

    describe('metrics', () => {
        test('should count the covered and total lines, functions, and branches of a file', () => {
            const collector = create(folder);
            collector.add(raw, new SourceMapper(script, false));
            const entry = collector.files.get(src)!;
            const metrics = collector.metrics(entry);
            const lineCounts = [ ...entry.lines.values() ];

            expect(metrics.functions).toEqual({ covered: 1, total: 2 });
            expect(metrics.branches).toEqual({ covered: 0, total: 1 });
            expect(metrics.lines).toEqual({ covered: lineCounts.filter(count => count > 0).length, total: lineCounts.length });
        });

        test('should add every file together without an entry', () => {
            const collector = create(folder);
            collector.files.set('/a.ts', { file: '/a.ts', lines: new Map([[ 1, 1 ], [ 2, 0 ]]), functions: new Map(), branches: new Map() });
            collector.files.set('/b.ts', { file: '/b.ts', lines: new Map([[ 1, 3 ]]), functions: new Map(), branches: new Map() });

            expect(collector.metrics()).toEqual({
                lines: { covered: 2, total: 3 },
                statements: { covered: 2, total: 3 },
                functions: { covered: 0, total: 0 },
                branches: { covered: 0, total: 0 }
            });
        });
    });

    describe('reset', () => {
        test('should drop every collected file', () => {
            const collector = create(folder);
            collector.add(raw, new SourceMapper(script, false));
            collector.reset();

            expect(collector.files.size).toBe(0);
            expect(collector.metrics().lines).toEqual({ covered: 0, total: 0 });
        });
    });
});
