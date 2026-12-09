/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import { Bias, SourceService } from '@remotex-labs/xmap';
import { coveragePlugin, instrument } from '@coverage/components/instrument.component';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

// The installed esbuild, since a bundled copy of its API cannot find its binary
const esbuild = createRequire(__filename)('esbuild');

const file = '/project/src/math.ts';

// Instruments, compiles, and runs the code in a fresh realm, then returns its exports and its counters
const execute = (code: string): { exports: any; counts: any } => {
    const { code: js } = esbuild.transformSync(instrument(code, file), { loader: 'ts', format: 'cjs' });
    const context: any = { module: { exports: {} } };
    context.exports = context.module.exports;
    runInNewContext(js, context);

    return { exports: context.module.exports, counts: runInNewContext(`globalThis.__xJetCoverage[${ JSON.stringify(file) }]`, context) };
};

describe('instrument', () => {
    test('should leave a file without code that runs as it is', () => {
        const code = 'export interface A { a: number }\nexport type B = string;\ndeclare const c: number;\n';

        expect(instrument(code, file)).toBe(code);
    });

    test('should count statements and leave imports, types, enums, and directives alone', () => {
        const { counts } = execute([
            '\'use strict\';',
            'interface A { a: number }',
            'enum E { A = 1 }',
            'const a = 1;',
            'export const b = a + 1;'
        ].join('\n'));

        expect(counts.m.s).toEqual([[ 4, 1 ], [ 5, 1 ]]);
        expect(counts.s).toEqual([ 1, 1 ]);
    });

    test('should count each function with its name, including methods, arrows, and constructors', () => {
        const { exports, counts } = execute([
            'export function named() { return 1; }',
            'export const arrow = () => 2;',
            'export class C { constructor() {} method() { return 3; } }',
            'export const object = { short() { return 4; } };'
        ].join('\n'));
        exports.named();
        new exports.C().method();

        expect(counts.m.f.map(([ name ]: [ string ]) => name)).toEqual([ 'named', 'arrow', 'constructor', 'method', 'short' ]);
        expect(counts.f).toEqual([ 1, 0, 1, 1, 0 ]);
    });

    test('should count both arms of if, else if, a missing else, ? :, && and ||', () => {
        const { exports, counts } = execute([
            'export function pick(a: number): number {',
            '    if (a > 1) return 1;',
            '    else if (a > 0) { return 2; }',
            '    return a < -1 ? 3 : (a === -1 && 4) || 5;',
            '}'
        ].join('\n'));

        expect([ exports.pick(2), exports.pick(1), exports.pick(-2), exports.pick(-1), exports.pick(0) ]).toEqual([ 1, 2, 3, 4, 5 ]);
        // then, else, inner then, inner missing else, ? arms, || left, || right, && left, && right
        expect(counts.b).toEqual([ 1, 4, 1, 3, 1, 2, 2, 1, 2, 1 ]);
    });

    test('should count each case of a switch and the body of a loop without braces', () => {
        const { exports, counts } = execute([
            'export function total(kind: number): number {',
            '    let sum = 0;',
            '    for (let index = 0; index < 3; index++) sum += index;',
            '    switch (kind) {',
            '        case 1: return sum;',
            '        default: return -1;',
            '    }',
            '}'
        ].join('\n'));

        expect(exports.total(1)).toBe(3);
        expect(counts.b).toEqual([ 1, 0 ]);
        expect(counts.s[counts.m.s.findIndex(([ line, column ]: Array<number>) => line === 3 && column === 45)]).toBe(3);
    });

    test('should leave code that does not parse as it is, for esbuild to report', () => {
        const code = 'export const a = ;\n';

        expect(instrument(code, file)).toBe(code);
    });

    test('should name private methods, accessors, and class fields', () => {
        const { counts } = execute('export class C { #hidden() {} get size() { return 1; } field = () => 2; }');

        expect(counts.m.f.map(([ name ]: [ string ]) => name)).toEqual([ '#hidden', 'size', 'field' ]);
    });

    test('should place counters by UTF-16 column, as JavaScript counts them, past text outside ASCII', () => {
        const { counts } = execute('const icon = \'😀\'; export const b = 1;');

        expect(counts.m.s).toEqual([[ 1, 1 ], [ 1, 20 ]]);
    });

    test('should register a file when it loads, even when none of its functions runs', () => {
        const { counts } = execute('export function never(): number {\n    return 1;\n}\n');

        expect(counts.f).toEqual([ 0 ]);
        expect(counts.s).toEqual([ 0 ]);
    });

    test('should map every token back to its original column', () => {
        const code = 'export function f(a: number) {\n    if (a) return a > 1 ? a : -a;\n}\n';
        const output = instrument(code, file);
        const map = JSON.parse(Buffer.from(output.split('base64,')[1], 'base64').toString());
        const lines = output.split('\n');
        const source = new SourceService(map, 'math.js');

        for (const token of [ 'return', 'a > 1', '-a' ]) {
            const column = lines[1].indexOf(token);
            const position = source.getPosition(2, column + 1, Bias.LOWER_BOUND)!;

            expect(code.split('\n')[1].slice(position.column - 1, position.column - 1 + token.length)).toBe(token);
        }

        expect(map.sourcesContent).toEqual([ code ]);
    });
});

describe('coveragePlugin', () => {
    let folder: string;

    beforeAll(() => {
        folder = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-instrument-')));
        writeFileSync(join(folder, 'covered.ts'), 'export const covered = 1;\n');
        writeFileSync(join(folder, 'skipped.ts'), 'export const skipped = 2;\n');
        writeFileSync(join(folder, 'entry.ts'), 'export * from \'./covered\';\nexport * from \'./skipped\';\n');
    });

    afterAll(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    test('should instrument only the files that coverage includes', async () => {
        const outfile = join(folder, 'out.js');
        await esbuild.build({
            entryPoints: [ join(folder, 'entry.ts') ],
            outfile,
            bundle: true,
            format: 'cjs',
            logLevel: 'silent',
            plugins: [ coveragePlugin(path => path === 'covered.ts', folder) ]
        });
        const bundle = readFileSync(outfile, 'utf8');

        expect(bundle).toContain(JSON.stringify(join(folder, 'covered.ts')));
        expect(bundle).not.toContain(JSON.stringify(join(folder, 'skipped.ts')));
    });
});
