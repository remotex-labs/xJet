/**
 * Imports
 */

import { tmpdir } from 'os';
import { buildSync } from 'esbuild';
import { join, resolve } from 'path';
import { StackProvider } from '@providers/stack.provider';
import { mkdtempSync, realpathSync, writeFileSync } from 'fs';

/**
 * Tests
 */

// The real path, since esbuild resolves the link that macOS puts in front of the temp folder
const root = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-stack-')));
const path = join(root, 'a.spec.ts');
writeFileSync(path, 'interface A { a: number }\n\nexport function reads(): void {\n    throw new Error(\'boom\');\n}\n');

const { outputFiles } = buildSync({
    entryPoints: [{ in: path, out: '0' }], bundle: true, write: false, outdir: 'xjet', sourcemap: 'external', format: 'cjs', logLevel: 'silent'
});

const map = outputFiles.find(file => file.path.endsWith('.map'))!.text;
const line = outputFiles.find(file => file.path.endsWith('.js'))!.text.split('\n').findIndex(text => text.includes('boom')) + 1;

describe('StackProvider', () => {
    test('should map a line of the bundle to the line of the source', () => {
        expect(new StackProvider(map, path, false).position(line, 5)).toMatchObject({ file: resolve(path), line: 4 });
    });

    test('should give undefined for an unknown line', () => {
        expect(new StackProvider(map, path, false).position(0, 0)).toBeUndefined();
    });

    test('should map the frames of the bundle, and take off the lines that a remote suite adds in front', () => {
        const stack = `Error: boom\n    at reads (${ path }:${ line + 3 }:11)\n    at node:internal/main:1:1`;
        const error = new StackProvider(map, path, false, 3).resolve({ name: 'Error', message: 'boom', stack });

        expect(error).toEqual({ name: 'Error', message: 'boom', frames: [{ fn: 'reads', file: resolve(path), line: 4, column: expect.any(Number) }] });
    });

    test('should keep the frames outside the project with verbose', () => {
        const stack = 'Error: x\n    at run (node:internal/main:1:1)';

        expect(new StackProvider(map, path, true).resolve({ name: 'Error', message: 'x', stack }).frames).toEqual([{ fn: 'run', file: 'node:internal/main', line: 1, column: 1 }]);
    });

    test('should keep the compared values and resolve the frames of each cause', () => {
        const stack = `Error: root\n    at reads (${ path }:${ line }:11)`;
        const causes = [{ name: 'Error', message: 'root', stack }];
        const error = new StackProvider(map, path, false).resolve({ name: 'Error', message: 'x', stack: '', expected: '2', actual: '1', causes });

        expect(error).toMatchObject({ expected: '2', actual: '1', causes: [{ message: 'root', frames: [{ fn: 'reads', line: 4 }] }] });
    });
});
