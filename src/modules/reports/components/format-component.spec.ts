/**
 * Imports
 */

import { tmpdir } from 'os';
import { join } from 'path';
import { strip, xterm } from '@remotex-labs/xansi';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { fullName, mark, plainError, seconds, short, where, writeReport } from '@reports/components/format.component';
import { codeFrame, duration, formatError, formatLog, formatSuite, formatSummary } from '@reports/components/format.component';

/**
 * Tests
 */

const summary = (overrides: object = {}): any => ({
    suites: [{ failed: true }, { failed: false }],
    tests: { passed: 2, failed: 1, skipped: 1, todo: 1 },
    failedSuites: 1,
    duration: 1500,
    bailed: false,
    ...overrides
});

describe('mark', () => {
    test.each`
        status        | expected
        ${ 'passed' } | ${ '✓' }
        ${ 'failed' } | ${ '✗' }
        ${ 'skipped' }| ${ '○' }
        ${ 'todo' }   | ${ '✎' }
    `('should mark $status with $expected', ({ status, expected }: any) => {
        expect(strip(mark(status))).toBe(expected);
    });
});

describe('duration', () => {
    test.each`
        ms         | expected
        ${ 0 }     | ${ '0 ms' }
        ${ 12.4 }  | ${ '12 ms' }
        ${ 999.4 } | ${ '999 ms' }
        ${ 1000 }  | ${ '1.00 s' }
        ${ 1420 }  | ${ '1.42 s' }
    `('should format $ms as $expected', ({ ms, expected }: any) => {
        expect(duration(ms)).toBe(expected);
    });
});

describe('short', () => {
    test('should make a path inside the working folder relative', () => {
        expect(short(join(process.cwd(), 'src', 'a.ts'))).toBe(join('src', 'a.ts'));
    });

    test('should keep a path outside the working folder absolute', () => {
        expect(short('/elsewhere/a.ts')).toBe('/elsewhere/a.ts');
    });
});

describe('where', () => {
    test('should print the short path, line, and column', () => {
        expect(where({ fn: '', file: join(process.cwd(), 'a.ts'), line: 3, column: 7 })).toBe('a.ts:3:7');
    });
});

describe('fullName', () => {
    test('should join the describes and the test name', () => {
        expect(fullName(<any> { path: [ 'a', 'b' ], name: 'c' })).toBe('a › b › c');
    });
});

describe('codeFrame', () => {
    let folder: string;

    beforeAll(() => {
        folder = mkdtempSync(join(tmpdir(), 'xjet-format-'));
    });

    afterAll(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    test('should print two highlighted lines around the frame and mark its column', () => {
        const file = join(folder, 'frame.ts');
        writeFileSync(file, [ 'one', 'two', '\tthree();', 'four', 'five', 'six' ].join('\n'));

        expect(strip(codeFrame({ fn: '', file, line: 3, column: 5 })).split('\n')).toEqual([
            '      1 | one',
            '      2 | two',
            '    > 3 |     three();',
            '        |     ^',
            '      4 | four',
            '      5 | five'
        ]);
    });

    test('should right-align the line numbers in the gutter', () => {
        const file = join(folder, 'wide.ts');
        writeFileSync(file, Array.from({ length: 12 }, (_, index) => `line ${ index + 1 }`).join('\n'));

        expect(strip(codeFrame({ fn: '', file, line: 9, column: 1 })).split('\n')).toEqual([
            '      7 | line 7',
            '      8 | line 8',
            '    > 9 | line 9',
            '        | ^',
            '     10 | line 10',
            '     11 | line 11'
        ]);
    });

    test('should return an empty string for a file that cannot be read or a line past its end', () => {
        const file = join(folder, 'short.ts');
        writeFileSync(file, 'only');

        expect(codeFrame({ fn: '', file: join(folder, 'missing.ts'), line: 1, column: 1 })).toBe('');
        expect(codeFrame({ fn: '', file, line: 5, column: 1 })).toBe('');
    });

    test('should print the code of the first frame inside formatError', () => {
        const file = join(folder, 'error.ts');
        writeFileSync(file, 'throw new Error();');
        const text = strip(formatError({ name: 'Error', message: 'boom', frames: [{ fn: 'run', file, line: 1, column: 1 }] }, '> '));

        expect(text.split('\n')).toEqual([
            '> Error: boom',
            '> ',
            '>     > 1 | throw new Error();',
            '>         | ^',
            '> ',
            `> at run (${ short(file) }:1:1)`
        ]);
    });
});

describe('formatError', () => {
    test('should print only the name and message without frames', () => {
        expect(strip(formatError({ name: 'TypeError', message: 'bad', frames: [] }))).toBe('    TypeError: bad');
    });

    test('should print each cause under a Caused by line', () => {
        const cause = { name: 'Error', message: 'root', frames: [{ fn: '', file: join(process.cwd(), 'c.ts'), line: 5, column: 6 }] };

        const text = strip(formatError({ name: 'Error', message: 'outer', frames: [], causes: [ cause ] }));

        expect(text).toBe('    Error: outer\n    \n    Caused by: Error: root\n      at c.ts:5:6');
    });

    test('should leave the frames out without a stack trace, and keep the message', () => {
        const frames = [{ fn: 'run', file: join(process.cwd(), 'missing.ts'), line: 1, column: 2 }];
        const text = strip(formatError({ name: 'Error', message: 'boom', frames, causes: [{ name: 'Error', message: 'root', frames }] }, '', false));

        expect(text).toBe('Error: boom\n\nCaused by: Error: root');
    });
});

describe('formatLog', () => {
    test('should print the level, the test path, the location, and the indented message', () => {
        const text = strip(formatLog({
            level: 'warn',
            message: 'a\nb',
            path: [ 'outer', 'test' ],
            location: { fn: '', file: join(process.cwd(), 'a.ts'), line: 2, column: 3 }
        }));

        expect(text).toBe('  WARN  outer › test (a.ts:2:3)\n      a\n      b');
    });
});

describe('formatSuite', () => {
    const result = (failed: boolean, overrides: object = {}): any => ({
        source: join(process.cwd(), 'a.spec.ts'),
        duration: 12,
        failed,
        errors: [],
        logs: [],
        tests: [
            { path: [ 'd' ], name: 'ok', status: 'passed', duration: 3, errors: [] },
            { path: [ 'd' ], name: 'bad', status: failed ? 'failed' : 'passed', duration: 4, errors: [{ name: 'Error', message: 'nope', frames: [] }] }
        ],
        ...overrides
    });

    test('should open with a red FAIL badge for a failed suite', () => {
        const text = formatSuite(result(true), false);

        expect(text.startsWith(xterm.inverse.bold.red(' FAIL '))).toBe(true);
        expect(strip(text).split('\n')[0]).toBe(' FAIL  a.spec.ts (12 ms)');
    });

    test('should open with a green PASS badge for a passed suite', () => {
        const text = formatSuite(result(false), false);

        expect(text.startsWith(xterm.inverse.bold.green(' PASS '))).toBe(true);
        expect(strip(text)).toBe(' PASS  a.spec.ts (12 ms)');
    });

    test('should list only the failed tests under a bullet header unless verbose', () => {
        const text = strip(formatSuite(result(true), false));

        expect(text).toContain('  ● d › bad');
        expect(text).toContain('    Error: nope');
        expect(text).not.toContain('d › ok');
    });

    test('should print the location of a failed test after its header', () => {
        const tests = [{ path: [], name: 'bad', status: 'failed', duration: 1, errors: [], location: { fn: '', file: join(process.cwd(), 'a.ts'), line: 4, column: 2 } }];

        expect(strip(formatSuite(result(true, { tests }), false))).toContain('  ● bad\n    a.ts:4:2\n');
    });

    test('should list every test when verbose', () => {
        const text = strip(formatSuite(result(false), true));

        expect(text).toContain(' PASS  a.spec.ts');
        expect(text).toContain('✓ d › ok 3 ms');
        expect(text).toContain('✓ d › bad 4 ms');
    });

    test('should print the logs and the errors of the suite itself', () => {
        const text = strip(formatSuite(result(true, {
            logs: [{ level: 'info', message: 'hello', path: [] }],
            errors: [{ name: 'Error', message: 'outside', frames: [] }]
        }), false));

        expect(text).toContain('  INFO \n      hello');
        expect(text).toContain('  Error: outside');
    });
});

describe('formatSummary', () => {
    test('should count the suites and every test status', () => {
        expect(strip(formatSummary(summary())).split('\n')).toEqual([
            'Test Suites: 1 failed, 1 passed, 2 total',
            'Tests:       1 failed, 2 passed, 1 skipped, 1 todo, 5 total',
            'Time:        1.50 s',
            'Ran all test suites.'
        ]);
    });

    test('should leave out the statuses with no tests', () => {
        const text = strip(formatSummary(summary({ failedSuites: 0, tests: { passed: 3, failed: 0, skipped: 0, todo: 0 } })));

        expect(text).toContain('Test Suites: 2 passed, 2 total');
        expect(text).toContain('Tests:       3 passed, 3 total');
    });

    test('should print the seed line when the order was shuffled', () => {
        expect(strip(formatSummary(summary({ seed: 42 }))).split('\n')[3]).toBe('Seed:        42 (rerun with --seed 42)');
    });

    test('should end with the bail notice instead of the closing line when the run stopped early', () => {
        const lines = strip(formatSummary(summary({ bailed: true }))).split('\n');

        expect(lines[lines.length - 1]).toBe('Stopped after the first failure (--bail).');
        expect(lines).not.toContain('Ran all test suites.');
    });

    test('should count the obsolete snapshots with the flag that removes them, and the removed ones', () => {
        const text = strip(formatSummary(summary({ snapshots: { written: 1, updated: 0, obsolete: 2, removed: 3 } })));

        expect(text).toContain('Snapshots:   1 written, 3 removed, 2 obsolete (remove with -u)');
    });

    test('should say that only the affected suites ran when changed files narrowed the run', () => {
        expect(strip(formatSummary(summary(), true)).split('\n').at(-1)).toBe('Ran the test suites that the changed files affect.');
    });
});

describe('writeReport', () => {
    let folder: string;

    beforeEach(() => {
        xJet.restoreAllMocks();

        folder = mkdtempSync(join(tmpdir(), 'xjet-report-'));
    });

    afterEach(() => {
        xJet.restoreAllMocks();
        rmSync(folder, { recursive: true, force: true });
    });

    test('should print the report with a closing newline without an output file', () => {
        const write = xJet.spyOn(process.stdout, 'write').mockReturnValue(true);
        writeReport(<any> {}, 'report');

        expect(write).toHaveBeenCalledWith('report\n');
    });

    test('should write the report into the output file, creating its folders', () => {
        const write = xJet.spyOn(process.stdout, 'write').mockReturnValue(true);
        const file = join(folder, 'nested', 'out.json');
        writeReport(<any> { outputFile: file }, '{}');

        expect(readFileSync(file, 'utf8')).toBe('{}');
        expect(write).not.toHaveBeenCalled();
    });
});

describe('plainError', () => {
    test('should print the name, message, and one at line per frame without styles', () => {
        const text = plainError({
            name: 'Error',
            message: xterm.red('boom'),
            frames: [
                { fn: 'run', file: join(process.cwd(), 'a.ts'), line: 1, column: 2 },
                { fn: '', file: join(process.cwd(), 'b.ts'), line: 3, column: 4 }
            ]
        });

        expect(text).toBe('Error: boom\n    at run (a.ts:1:2)\n    at b.ts:3:4');
    });

    test('should print only the name and message without frames', () => {
        expect(plainError({ name: 'TypeError', message: 'bad', frames: [] })).toBe('TypeError: bad');
    });

    test('should add each cause with its frames', () => {
        const cause = { name: 'Error', message: 'root', frames: [{ fn: 'connect', file: join(process.cwd(), 'c.ts'), line: 5, column: 6 }] };

        expect(plainError({ name: 'Error', message: 'outer', frames: [], causes: [ cause ] })).toBe('Error: outer\nCaused by: Error: root\n    at connect (c.ts:5:6)');
    });

    test('should leave every frame out without a stack trace', () => {
        const cause = { name: 'Error', message: 'root', frames: [{ fn: 'connect', file: join(process.cwd(), 'c.ts'), line: 5, column: 6 }] };

        expect(plainError({ ...cause, message: 'outer', causes: [ cause ] }, false)).toBe('Error: outer\nCaused by: Error: root');
    });
});

describe('seconds', () => {
    test.each`
        ms          | expected
        ${ 0 }      | ${ '0.000' }
        ${ 12.4 }   | ${ '0.012' }
        ${ 1500 }   | ${ '1.500' }
    `('should format $ms ms as $expected seconds', ({ ms, expected }: any) => {
        expect(seconds(ms)).toBe(expected);
    });
});
