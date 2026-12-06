/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInThisContext } from 'node:vm';
import { createRequire } from 'node:module';
import { SourceMapper } from '@providers/stack.provider';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

// The installed esbuild, since a bundled copy of its API cannot find its binary
const esbuild = createRequire(__filename)('esbuild');

const source = [
    'export function boom(): never {',
    '    throw new Error(\'boom\');',
    '}',
    '',
    'export async function later(): Promise<void> {',
    '    await Promise.resolve();',
    '    boom();',
    '}',
    ''
].join('\n');

describe('SourceMapper', () => {
    let folder: string;
    let script: string;
    let src: string;
    let throwAt: { line: number; column: number };
    let callAt: { line: number; column: number };

    const find = (code: string, text: string): { line: number; column: number } => {
        const lines = code.split('\n');
        const index = lines.findIndex(line => line.includes(text));

        return { line: index + 1, column: lines[index].indexOf(text) + 1 };
    };

    beforeAll(() => {
        folder = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-stack-')));
        src = join(folder, 'src.ts');
        script = join(folder, 'out.js');
        writeFileSync(src, source);
        esbuild.buildSync({
            entryPoints: [ src ], outfile: script, bundle: true, format: 'cjs', sourcemap: 'external', logLevel: 'silent'
        });

        const code = readFileSync(script, 'utf8');
        throwAt = find(code, 'new Error("boom")');
        callAt = find(code, 'boom();');
    });

    afterAll(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    describe('position', () => {
        test('should map a generated position to its source file, line, and column', () => {
            const mapper = new SourceMapper(script, false);

            expect(mapper.position(throwAt)).toEqual({ fn: '', file: src, line: 2, column: 11 });
            expect(mapper.position(callAt)).toMatchObject({ file: src, line: 7, column: 5 });
        });

        test('should return undefined when the script has no source map', () => {
            const mapper = new SourceMapper(join(folder, 'missing.js'), false);

            expect(mapper.position(throwAt)).toBeUndefined();
        });

        test('should return undefined when the source map is not valid JSON', () => {
            const broken = join(folder, 'broken.js');
            writeFileSync(`${ broken }.map`, '{ not json');

            expect(new SourceMapper(broken, false).position({ line: 1, column: 1 })).toBeUndefined();
        });
    });

    describe('segments', () => {
        test('should hand every mapping in generated order with 0-based generated and 1-based source positions', () => {
            const segments: Array<Array<unknown>> = [];
            new SourceMapper(script, false).segments((...args) => segments.push(args));

            expect(segments.length).toBeGreaterThan(5);
            expect(segments).toContainEqual([ throwAt.line - 1, throwAt.column - 1, src, 2, 11 ]);
            for (let index = 1; index < segments.length; index++) {
                const [ line, column ] = <Array<number>> segments[index];
                const [ lastLine, lastColumn ] = <Array<number>> segments[index - 1];
                expect(line > lastLine || (line === lastLine && column > lastColumn)).toBe(true);
            }
        });

        test('should call nothing when the script has no source map', () => {
            const each = xJet.fn();
            new SourceMapper(join(folder, 'missing.js'), false).segments(each);

            expect(each).not.toHaveBeenCalled();
        });
    });

    describe('resolve', () => {
        const stack = (...frames: Array<string>): string => [ 'Error: boom', ...frames.map(frame => `    at ${ frame }`) ].join('\n');

        test('should map the frames of the script and keep the name and message', () => {
            const mapper = new SourceMapper(script, false);
            const resolved = mapper.resolve({
                name: 'Error',
                message: 'boom',
                stack: stack(`boom (${ script }:${ throwAt.line }:${ throwAt.column })`)
            });

            expect(resolved).toEqual({ name: 'Error', message: 'boom', frames: [{ fn: 'boom', file: src, line: 2, column: 11 }] });
        });

        test('should read an async frame and a frame without a function name', () => {
            const mapper = new SourceMapper(script, false);
            const { frames } = mapper.resolve({
                name: 'Error',
                message: 'boom',
                stack: stack(`async later (${ script }:${ callAt.line }:${ callAt.column })`, `${ script }:${ throwAt.line }:${ throwAt.column }`)
            });

            expect(frames).toEqual([
                { fn: 'later', file: src, line: 7, column: 5 },
                { fn: '', file: src, line: 2, column: 11 }
            ]);
        });

        test('should not name a frame Object.<anonymous>', () => {
            const mapper = new SourceMapper(script, false);
            const { frames } = mapper.resolve({
                name: 'Error',
                message: 'boom',
                stack: stack(`Object.<anonymous> (${ script }:${ throwAt.line }:${ throwAt.column })`)
            });

            expect(frames[0].fn).toBe('');
        });

        test('should keep other project frames as they are and read file URLs', () => {
            const other = join(folder, 'other.js');
            const { frames } = new SourceMapper(script, false).resolve({
                name: 'Error',
                message: 'boom',
                stack: stack(`helper (${ pathToFileURL(other).href }:3:4)`, `${ other }:5:6`)
            });

            expect(frames).toEqual([
                { fn: 'helper', file: other, line: 3, column: 4 },
                { fn: '', file: other, line: 5, column: 6 }
            ]);
        });

        test('should drop Node.js and node_modules frames, and lines that are not frames', () => {
            const { frames } = new SourceMapper(script, false).resolve({
                name: 'Error',
                message: 'boom',
                stack: stack(
                    'process.processTicksAndRejections (node:internal/process/task_queues:104:5)',
                    'dep (/project/node_modules/dep/index.js:1:2)',
                    'new Promise (<anonymous>)',
                    `${ join(folder, 'kept.js') }:1:1`
                )
            });

            expect(frames).toEqual([{ fn: '', file: join(folder, 'kept.js'), line: 1, column: 1 }]);
        });

        test('should keep every frame when verbose', () => {
            const { frames } = new SourceMapper(script, true).resolve({
                name: 'Error',
                message: 'boom',
                stack: stack(
                    'process.processTicksAndRejections (node:internal/process/task_queues:104:5)',
                    'dep (/project/node_modules/dep/index.js:1:2)'
                )
            });

            expect(frames.map(frame => frame.file)).toEqual([ 'node:internal/process/task_queues', '/project/node_modules/dep/index.js' ]);
        });

        test('should drop a frame of the script that the map cannot place', () => {
            const { frames } = new SourceMapper(join(folder, 'missing.js'), true).resolve({
                name: 'Error',
                message: 'boom',
                stack: stack(`${ join(folder, 'missing.js') }:1:1`)
            });

            expect(frames).toEqual([]);
        });

        test('should return no frames for an error without a stack', () => {
            expect(new SourceMapper(script, false).resolve({ name: 'TypeError', message: 'bad' })).toEqual({ name: 'TypeError', message: 'bad', frames: [] });
        });

        test('should map the stack of an error that the script really threw', () => {
            const module = { exports: <Record<string, () => void>> {} };
            const wrapped = `(function (module, exports) {${ readFileSync(script, 'utf8') }\n})`;
            runInThisContext(wrapped, { filename: script })(module, module.exports);
            let error: Error | undefined;
            try {
                module.exports.boom();
            } catch (thrown) {
                error = <Error> thrown;
            }

            const { frames } = new SourceMapper(script, false).resolve({ name: error!.name, message: error!.message, stack: error!.stack });

            expect(frames[0]).toEqual({ fn: 'Object.boom', file: src, line: 2, column: 11 });
        });
    });
});
