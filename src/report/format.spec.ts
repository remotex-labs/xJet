/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strip } from '@remotex-labs/xansi';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { codeFrame, duration, formatError, formatLog, formatSuite, formatSummary, fullName, mark, short, where } from '@report/format';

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

    test('should print two lines around the frame and mark its column', () => {
        const file = join(folder, 'frame.ts');
        writeFileSync(file, [ 'one', 'two', '\tthree();', 'four', 'five', 'six' ].join('\n'));

        expect(strip(codeFrame({ fn: '', file, line: 3, column: 5 })).split('\n')).toEqual([
            '   1 | one',
            '   2 | two',
            '>  3 |     three();',
            '     |     ^',
            '   4 | four',
            '   5 | five'
        ]);
    });

    test('should widen the gutter for the last line number shown', () => {
        const file = join(folder, 'wide.ts');
        writeFileSync(file, Array.from({ length: 12 }, (_, index) => `line ${ index + 1 }`).join('\n'));

        expect(strip(codeFrame({ fn: '', file, line: 9, column: 1 })).split('\n')).toEqual([
            '    7 | line 7',
            '    8 | line 8',
            '>   9 | line 9',
            '      | ^',
            '   10 | line 10',
            '   11 | line 11'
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
            '> >  1 | throw new Error();',
            '>      | ^',
            '> ',
            `> at run (${ short(file) }:1:1)`
        ]);
    });
});

describe('formatError', () => {
    test('should print only the name and message without frames', () => {
        expect(strip(formatError({ name: 'TypeError', message: 'bad', frames: [] }))).toBe('    TypeError: bad');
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
    const result = (failed: boolean): any => ({
        source: join(process.cwd(), 'a.spec.ts'),
        duration: 12,
        failed,
        errors: [],
        logs: [],
        tests: [
            { path: [ 'd' ], name: 'ok', status: 'passed', duration: 3, errors: [] },
            { path: [ 'd' ], name: 'bad', status: failed ? 'failed' : 'passed', duration: 4, errors: [{ name: 'Error', message: 'nope', frames: [] }] }
        ]
    });

    test('should list only the failed tests unless verbose', () => {
        const text = strip(formatSuite(result(true), false));

        expect(text).toContain(' FAIL  a.spec.ts (12 ms)');
        expect(text).toContain('✗ d › bad');
        expect(text).toContain('Error: nope');
        expect(text).not.toContain('d › ok');
    });

    test('should list every test when verbose', () => {
        const text = strip(formatSuite(result(false), true));

        expect(text).toContain(' PASS  a.spec.ts');
        expect(text).toContain('✓ d › ok 3 ms');
    });
});

describe('formatSummary', () => {
    test('should count the suites and every test status', () => {
        expect(strip(formatSummary(summary())).split('\n')).toEqual([
            'Suites:  1 failed, 1 passed, 2 total',
            'Tests:   1 failed, 2 passed, 1 skipped, 1 todo, 5 total',
            'Time:    1.50 s'
        ]);
    });

    test('should leave out the statuses with no tests', () => {
        const text = strip(formatSummary(summary({ failedSuites: 0, tests: { passed: 3, failed: 0, skipped: 0, todo: 0 } })));

        expect(text).toContain('Suites:  2 passed, 2 total');
        expect(text).toContain('Tests:   3 passed, 3 total');
    });

    test('should print the seed line when the order was shuffled', () => {
        expect(strip(formatSummary(summary({ seed: 42 })))).toContain('Seed:    42 (rerun with --seed 42)');
    });

    test('should print the bail notice when the run stopped early', () => {
        expect(strip(formatSummary(summary({ bailed: true })))).toContain('Stopped after the first failure (--bail).');
    });
});
