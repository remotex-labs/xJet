/**
 * Imports
 */

import { join } from 'node:path';
import { forceInject, inject } from '@remotex-labs/xinject';
import { ConfigurationService } from '@services/configuration.service';
import { CollectorService } from '@coverage/services/collector.service';
import { DefaultConfiguration } from '@constants/configuration.constant';

/**
 * Tests
 */

const cwd = '/project';
const src = join(cwd, 'src', 'math.ts');

// The counters of src/math.ts after a suite: `used` ran with its `if` false, `unused` never ran
const counts = (overrides: object = {}): any => ({
    m: {
        s: [[ 2, 5 ], [ 3, 9 ], [ 5, 5 ], [ 9, 5 ], [ 5, 12 ]],
        f: [[ 'used', 1, 8 ], [ 'unused', 8, 8 ]],
        b: [[ 3, 9 ], [ 2, 5 ]]
    },
    s: [ 1, 0, 1, 0, 1 ],
    f: [ 1, 0 ],
    b: [ 0, 1 ],
    ...overrides
});

const create = (overrides: object = {}): CollectorService => {
    inject(ConfigurationService).set({
        ...DefaultConfiguration,
        coverage: { enabled: true, include: [ '**' ], exclude: [ '**/*.spec.ts' ], reporters: [ 'text' ], directory: 'coverage', ...overrides }
    });

    return forceInject(CollectorService, cwd);
};

describe('CollectorService', () => {
    afterAll(() => {
        inject(ConfigurationService).set(DefaultConfiguration);
    });

    describe('add', () => {
        test('should count each line as often as its most-run statement', () => {
            const collector = create();
            collector.add({ [src]: counts() });

            expect([ ...collector.files.get(src)!.lines ].sort(([ a ], [ b ]) => a - b)).toEqual([[ 2, 1 ], [ 3, 0 ], [ 5, 1 ], [ 9, 0 ]]);
        });

        test('should record each function with its name, position, and count', () => {
            const collector = create();
            collector.add({ [src]: counts() });

            expect([ ...collector.files.get(src)!.functions.values() ]).toEqual([
                { name: 'used', line: 1, column: 8, count: 1 },
                { name: 'unused', line: 8, column: 8, count: 0 }
            ]);
        });

        test('should record each branch arm with its position and count', () => {
            const collector = create();
            collector.add({ [src]: counts() });

            expect([ ...collector.files.get(src)!.branches.values() ]).toEqual([
                { line: 3, column: 9, count: 0 },
                { line: 2, column: 5, count: 1 }
            ]);
        });

        test('should add the counts of the same source from several suites', () => {
            const collector = create();
            collector.add({ [src]: counts() });
            collector.add({ [src]: counts({ s: [ 2, 1, 0, 0, 0 ], f: [ 2, 1 ], b: [ 1, 1 ] }) });
            const entry = collector.files.get(src)!;

            expect(entry.lines.get(2)).toBe(3);
            expect(entry.lines.get(3)).toBe(1);
            expect([ ...entry.functions.values() ].map(fn => fn.count)).toEqual([ 3, 1 ]);
            expect([ ...entry.branches.values() ].map(branch => branch.count)).toEqual([ 1, 2 ]);
        });

        test('should leave out sources that exclude matches', () => {
            const collector = create({ exclude: [ 'src/**' ] });
            collector.add({ [src]: counts() });

            expect(collector.files.size).toBe(0);
        });

        test('should leave out sources that include does not match', () => {
            const collector = create({ include: [ 'lib/**' ] });
            collector.add({ [src]: counts() });

            expect(collector.files.size).toBe(0);
        });

        test('should leave out sources outside the project folder', () => {
            const collector = create();
            collector.add({ '/elsewhere/a.ts': counts() });

            expect(collector.files.size).toBe(0);
        });
    });

    describe('metrics', () => {
        test('should count the covered and total lines, functions, and branches of a file', () => {
            const collector = create();
            collector.add({ [src]: counts() });

            expect(collector.metrics(collector.files.get(src))).toEqual({
                lines: { covered: 2, total: 4 },
                statements: { covered: 2, total: 4 },
                functions: { covered: 1, total: 2 },
                branches: { covered: 1, total: 2 }
            });
        });

        test('should add every file together without an entry', () => {
            const collector = create();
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
            const collector = create();
            collector.add({ [src]: counts() });
            collector.reset();

            expect(collector.files.size).toBe(0);
            expect(collector.metrics().lines).toEqual({ covered: 0, total: 0 });
        });
    });
});
