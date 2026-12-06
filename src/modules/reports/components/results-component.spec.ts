/**
 * Imports
 */

import { join } from 'node:path';
import { strip } from '@remotex-labs/xansi';
import { Results } from '@reports/components/results.component';

/**
 * Tests
 */

const a = join(process.cwd(), 'a.spec.ts');
const b = join(process.cwd(), 'b.spec.ts');
const error = { name: 'Error', message: 'nope', frames: [] };

describe('Results', () => {
    let results: Results;

    const names = (): Array<string> => results.rows.map(row => row.name ?? row.source);

    // A host that records the text of each painted line, enough for draw to run without a screen
    const host = (w: number, h: number, focused = true): Array<string> => {
        const lines: Array<string> = Array(h).fill('');
        results.host = <any> {
            focused: focused ? results : undefined,
            invalidate: (): void => undefined,
            text: (x: number, y: number, text: string, limit: number, keep: boolean): number => {
                const plain = strip(text);
                lines[y] = keep || x > 0 ? lines[y].padEnd(x).slice(0, x) + plain : plain;

                return x + plain.length;
            }
        };
        results.set({ x: 0, y: 0, w, h });

        return lines;
    };

    beforeEach(() => {
        results = new Results();
    });

    test('should take keys', () => {
        expect(results.focusable).toBe(true);
    });

    describe('file', () => {
        test('should add a running row for the file without counting it as a test', () => {
            results.file(a);

            expect(results.rows).toEqual([{ source: a, state: 'running', start: expect.any(Number), errors: [] }]);
            expect(results.counts.running).toBe(0);
        });
    });

    describe('start', () => {
        test('should add a running test row and count it', () => {
            results.file(a);
            results.start(a, 'd › t');

            expect(results.rows[1]).toEqual({ source: a, name: 'd › t', state: 'running', start: expect.any(Number), errors: [] });
            expect(results.counts.running).toBe(1);
        });

        test('should keep each test under its own file while suites run at once', () => {
            results.file(a);
            results.file(b);
            results.start(a, 'a1');
            results.start(b, 'b1');
            results.start(a, 'a2');

            expect(names()).toEqual([ a, 'a1', 'a2', b, 'b1' ]);
        });
    });

    describe('end', () => {
        test('should move a running test to its final state with its errors and time', () => {
            results.file(a);
            results.start(a, 't');
            results.end(a, 't', 'failed', [ error ], 12);

            expect(results.rows[1]).toMatchObject({ name: 't', state: 'failed', errors: [ error ], ms: 12 });
            expect(results.counts).toEqual({ running: 0, passed: 0, failed: 1, skipped: 0, todo: 0 });
        });

        test('should add the row of a test that never started, as for a skipped one', () => {
            results.file(a);
            results.end(a, 'skip', 'skipped', [], 0);
            results.end(a, 'later', 'todo', [], 0);

            expect(names()).toEqual([ a, 'skip', 'later' ]);
            expect(results.counts).toEqual({ running: 0, passed: 0, failed: 0, skipped: 1, todo: 1 });
        });
    });

    describe('done', () => {
        test('should set the file row to failed or passed with its errors and time', () => {
            results.file(a);
            results.file(b);
            results.done(a, true, [ error ], 30);
            results.done(b, false, [], 5);

            expect(results.rows[0]).toMatchObject({ state: 'failed', errors: [ error ], ms: 30 });
            expect(results.rows[1]).toMatchObject({ state: 'passed', errors: [], ms: 5 });
        });

        test('should put a later row of a finished file at the end', () => {
            results.file(a);
            results.file(b);
            results.done(a, false, [], 1);
            results.end(a, 'late', 'passed', [], 1);

            expect(names()).toEqual([ a, b, 'late' ]);
        });

        test('should ignore a file it never started', () => {
            results.done(a, false, [], 1);

            expect(results.rows).toEqual([]);
        });
    });

    describe('selected', () => {
        test('should return the row under the cursor, or undefined for an empty list', () => {
            expect(results.selected).toBeUndefined();

            results.file(a);
            results.start(a, 't');
            results.cursor = 1;

            expect(results.selected?.name).toBe('t');
        });
    });

    describe('key', () => {
        beforeEach(() => {
            results.file(a);
            for (let index = 0; index < 20; index++) results.end(a, `t${ index }`, 'passed', [], 1);
            results.set({ h: 6 });
        });

        test('should move the cursor and stop following the newest row', () => {
            expect(results.key({ name: 'down' } as any)).toBe(true);
            expect(results.cursor).toBe(1);
            expect(results.follow).toBe(false);
        });

        test('should move a page at a time, kept inside the list', () => {
            results.key({ name: 'pageDown' } as any);

            expect(results.cursor).toBe(5);

            results.key({ name: 'up' } as any);
            results.key({ name: 'home' } as any);
            results.key({ name: 'up' } as any);

            expect(results.cursor).toBe(0);
        });

        test('should jump to the last row and follow again on End', () => {
            results.key({ name: 'down' } as any);
            results.key({ name: 'end' } as any);

            expect(results.cursor).toBe(20);
            expect(results.follow).toBe(true);
        });

        test('should leave a key that does not navigate to others', () => {
            expect(results.key({ name: 'q' } as any)).toBe(false);
            expect(results.cursor).toBe(0);
        });
    });

    describe('draw', () => {
        test('should paint a row per file and per test with its icon and time', () => {
            results.file(a);
            results.end(a, 'ok', 'passed', [], 3);
            results.end(a, 'bad', 'failed', [ error ], 4);
            results.done(a, true, [], 9);
            const lines = host(40, 4, false);
            results.draw();

            expect(lines[0]).toMatch(/^ {2}✗ a\.spec\.ts +9ms$/);
            expect(lines[1]).toMatch(/^ {4}✓ ok +3ms$/);
            expect(lines[2]).toMatch(/^ {4}✗ bad +4ms$/);
            expect(lines[3]).toBe('');
        });

        test('should follow the newest running row and mark it when focused', () => {
            results.file(a);
            for (let index = 0; index < 5; index++) results.end(a, `t${ index }`, 'passed', [], 1);
            results.start(a, 'now');
            const lines = host(40, 3);
            results.draw();

            expect(results.cursor).toBe(6);
            expect(results.offset).toBe(4);
            expect(lines[2].startsWith('❯')).toBe(true);
            expect(lines[2]).toContain('now');
        });

        test('should keep following the running row when finished rows land before it', () => {
            results.file(a);
            results.file(b);
            results.start(b, 'running');
            results.end(a, 'skipped', 'skipped', [], 0);
            host(40, 10);
            results.draw();

            expect(results.selected?.name).toBe('running');
        });

        test('should draw a scrollbar when the list is taller than the view', () => {
            results.file(a);
            for (let index = 0; index < 9; index++) results.end(a, `t${ index }`, 'passed', [], 1);
            const lines = host(30, 5);
            results.draw();

            expect(lines.every(line => /[┃│]$/.test(line))).toBe(true);
        });
    });
});
