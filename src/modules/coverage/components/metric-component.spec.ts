/**
 * Imports
 */

import { emptyMetrics, isFull, percent, sumMetrics, tally, watermark } from '@coverage/components/metric.component';

/**
 * Tests
 */

const metrics = (lines: [ number, number ], functions: [ number, number ] = [ 0, 0 ], branches: [ number, number ] = [ 0, 0 ]): any => ({
    lines: { covered: lines[0], total: lines[1] },
    statements: { covered: lines[0], total: lines[1] },
    functions: { covered: functions[0], total: functions[1] },
    branches: { covered: branches[0], total: branches[1] }
});

describe('tally', () => {
    test('should count a covered entry in both the total and the covered count', () => {
        const metric = { covered: 0, total: 0 };
        tally(metric, 3);

        expect(metric).toEqual({ covered: 1, total: 1 });
    });

    test('should count an entry that never ran only in the total', () => {
        const metric = { covered: 1, total: 1 };
        tally(metric, 0);

        expect(metric).toEqual({ covered: 1, total: 2 });
    });
});

describe('percent', () => {
    test.each`
        covered  | total    | expected
        ${ 0 }   | ${ 0 }   | ${ 100 }
        ${ 1 }   | ${ 2 }   | ${ 50 }
        ${ 1 }   | ${ 3 }   | ${ 33.33 }
        ${ 2 }   | ${ 3 }   | ${ 66.66 }
        ${ 0 }   | ${ 5 }   | ${ 0 }
    `('should report $covered of $total as $expected', ({ covered, total, expected }: any) => {
        expect(percent({ covered, total })).toBe(expected);
    });
});

describe('emptyMetrics', () => {
    test('should return the four metrics with nothing counted', () => {
        expect(emptyMetrics()).toEqual(metrics([ 0, 0 ]));
    });

    test('should return a fresh object on every call', () => {
        const first = emptyMetrics();
        first.lines.total = 5;

        expect(emptyMetrics().lines.total).toBe(0);
    });
});

describe('sumMetrics', () => {
    test('should add the covered and total counts of every metric', () => {
        const sum = sumMetrics([ metrics([ 1, 2 ], [ 1, 1 ], [ 0, 2 ]), metrics([ 3, 4 ], [ 0, 1 ], [ 1, 1 ]) ]);

        expect(sum).toEqual(metrics([ 4, 6 ], [ 1, 2 ], [ 1, 3 ]));
    });

    test('should return empty metrics for an empty list', () => {
        expect(sumMetrics([])).toEqual(emptyMetrics());
    });

    test('should leave the metrics it adds unchanged', () => {
        const one = metrics([ 1, 2 ]);
        sumMetrics([ one, one ]);

        expect(one).toEqual(metrics([ 1, 2 ]));
    });
});

describe('isFull', () => {
    test.each(
        { case: 'every metric covered', value: metrics([ 2, 2 ], [ 1, 1 ], [ 3, 3 ]), expected: true },
        { case: 'nothing to cover', value: metrics([ 0, 0 ]), expected: true },
        { case: 'one uncovered line', value: metrics([ 1, 2 ], [ 1, 1 ], [ 3, 3 ]), expected: false },
        { case: 'one uncovered branch', value: metrics([ 2, 2 ], [ 1, 1 ], [ 2, 3 ]), expected: false },
        { case: 'one uncovered function', value: metrics([ 2, 2 ], [ 0, 1 ]), expected: false }
    )('should report $expected for $case', ({ value, expected }: any) => {
        expect(isFull(value)).toBe(expected);
    });
});

describe('watermark', () => {
    test.each`
        value       | expected
        ${ 100 }    | ${ 'high' }
        ${ 80 }     | ${ 'high' }
        ${ 79.99 }  | ${ 'medium' }
        ${ 50 }     | ${ 'medium' }
        ${ 49.99 }  | ${ 'low' }
        ${ 0 }      | ${ 'low' }
    `('should rate $value percent $expected', ({ value, expected }: any) => {
        expect(watermark(value)).toBe(expected);
    });
});
