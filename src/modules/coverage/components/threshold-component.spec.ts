/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FileCoverageInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { forceInject } from '@remotex-labs/xinject';
import { CollectorService } from '@coverage/services/collector.service';
import { checkThresholds } from '@coverage/components/threshold.component';

/**
 * Tests
 */

const cwd = '/project';

const entry = (file: string, covered: number, total: number, functions: Array<number> = [], branches: Array<number> = []): FileCoverageInterface => ({
    file: `${ cwd }/${ file }`,
    lines: new Map(Array.from({ length: total }, (_, index) => [ index + 1, index < covered ? 1 : 0 ])),
    functions: new Map(functions.map((count, index) => [ `${ index + 1 }:1`, { name: `f${ index }`, line: index + 1, column: 1, count }])),
    branches: new Map(branches.map((count, index) => [ `${ index + 1 }:2`, { line: index + 1, column: 2, count }]))
});

const collect = (...files: Array<FileCoverageInterface>): CollectorService => {
    const collector = forceInject(CollectorService, cwd);
    for (const file of files) collector.files.set(file.file, file);

    return collector;
};

// lines 8/12, functions 1/2, branches 1/2 over the run
const project = (): CollectorService => collect(
    entry('src/core/a.ts', 4, 4, [ 1 ], [ 1, 0 ]),
    entry('src/core/b.ts', 1, 4, [ 0 ]),
    entry('src/util.service.ts', 1, 2),
    entry('src/api.service.ts', 2, 2)
);

describe('checkThresholds', () => {
    describe('the global threshold', () => {
        test('should return nothing without thresholds', () => {
            expect(checkThresholds(project(), undefined, cwd)).toEqual([]);
            expect(checkThresholds(project(), {}, cwd)).toEqual([]);
        });

        test('should read a flat set of minimums as the global threshold', () => {
            expect(checkThresholds(project(), { lines: 70, functions: 40 }, cwd)).toEqual([ 'xJet: "global" coverage threshold for lines (70%) not met: 66.66%' ]);
        });

        test('should read the global key', () => {
            expect(checkThresholds(project(), { global: { branches: 60 } }, cwd)).toEqual([ 'xJet: "global" coverage threshold for branches (60%) not met: 50%' ]);
        });

        test('should report every metric that falls short, in the order statements, branches, functions, lines', () => {
            expect(checkThresholds(project(), { lines: 90, functions: 90, branches: 90, statements: 90 }, cwd)).toEqual([
                'xJet: "global" coverage threshold for statements (90%) not met: 66.66%',
                'xJet: "global" coverage threshold for branches (90%) not met: 50%',
                'xJet: "global" coverage threshold for functions (90%) not met: 50%',
                'xJet: "global" coverage threshold for lines (90%) not met: 66.66%'
            ]);
        });

        test('should pass a percentage equal to the minimum', () => {
            expect(checkThresholds(project(), { functions: 50, branches: 50 }, cwd)).toEqual([]);
        });

        test('should pass a zero minimum', () => {
            expect(checkThresholds(project(), { lines: 0 }, cwd)).toEqual([]);
        });

        test('should read a negative minimum as the most items that may stay uncovered', () => {
            expect(checkThresholds(project(), { lines: -3 }, cwd)).toEqual([ 'xJet: Uncovered count for lines (4) exceeds "global" threshold (3)' ]);
        });

        test('should pass a negative minimum that the uncovered count equals', () => {
            expect(checkThresholds(project(), { lines: -4, functions: -1 }, cwd)).toEqual([]);
        });

        test('should pass when there is no file to check', () => {
            expect(checkThresholds(collect(), { lines: 100 }, cwd)).toEqual([]);
        });
    });

    describe('the path thresholds', () => {
        test('should check the files of a folder together', () => {
            expect(checkThresholds(project(), { './src/core/': { lines: 70, functions: -0.5 } }, cwd)).toEqual([
                'xJet: Uncovered count for functions (1) exceeds "./src/core/" threshold (0.5)',
                'xJet: "./src/core/" coverage threshold for lines (70%) not met: 62.5%'
            ]);
        });

        test('should match a folder given without a trailing slash', () => {
            expect(checkThresholds(project(), { 'src/core': { lines: 70 } }, cwd)).toEqual([ 'xJet: "src/core" coverage threshold for lines (70%) not met: 62.5%' ]);
        });

        test('should check a single file', () => {
            expect(checkThresholds(project(), { './src/core/b.ts': { lines: 50 } }, cwd)).toEqual([ 'xJet: "./src/core/b.ts" coverage threshold for lines (50%) not met: 25%' ]);
        });

        test('should not match a sibling whose name starts with the folder name', () => {
            const collector = collect(entry('src/core/a.ts', 1, 1), entry('src/core-old/a.ts', 0, 1));

            expect(checkThresholds(collector, { 'src/core': { lines: 100 } }, cwd)).toEqual([]);
        });

        test('should take the files of a path out of the global threshold', () => {
            expect(checkThresholds(project(), { global: { lines: 75 }, './src/core/': { lines: 0 } }, cwd)).toEqual([]);
        });

        test('should report the global failures before the others', () => {
            expect(checkThresholds(project(), { './src/core/': { lines: 100 }, global: { lines: 100 } }, cwd)).toEqual([
                'xJet: "global" coverage threshold for lines (100%) not met: 75%',
                'xJet: "./src/core/" coverage threshold for lines (100%) not met: 62.5%'
            ]);
        });

        test('should report a path that matches no file', () => {
            expect(checkThresholds(project(), { './src/missing/': { lines: 0 } }, cwd)).toEqual([ 'xJet: Coverage data for ./src/missing/ was not found.' ]);
        });

        test('should resolve a path against the working folder by default', () => {
            const collector = forceInject(CollectorService, process.cwd());
            collector.files.set(`${ process.cwd() }/src/x.ts`, { ...entry('x', 0, 1), file: `${ process.cwd() }/src/x.ts` });

            expect(checkThresholds(collector, { './src/': { lines: 10 } })).toEqual([ 'xJet: "./src/" coverage threshold for lines (10%) not met: 0%' ]);
        });
    });

    describe('the glob thresholds', () => {
        test('should check each matching file on its own, named by its path', () => {
            const failures = checkThresholds(project(), { '**/*.service.ts': { lines: 60 } }, cwd);

            expect(failures).toEqual([ 'xJet: "src/util.service.ts" coverage threshold for lines (60%) not met: 50%' ]);
        });

        test('should ignore a leading ./ in the glob', () => {
            const failures = checkThresholds(project(), { './src/*.service.ts': { lines: -0.5 } }, cwd);

            expect(failures).toEqual([ 'xJet: Uncovered count for lines (1) exceeds "src/util.service.ts" threshold (0.5)' ]);
        });

        test('should take the matching files out of the global threshold', () => {
            const failures = checkThresholds(project(), { global: { lines: 70 }, 'src/*.service.ts': { lines: 0 } }, cwd);

            expect(failures).toEqual([ 'xJet: "global" coverage threshold for lines (70%) not met: 62.5%' ]);
        });

        test('should report a glob that matches no file', () => {
            expect(checkThresholds(project(), { '**/*.model.ts': { lines: 0 } }, cwd)).toEqual([ 'xJet: Coverage data for **/*.model.ts was not found.' ]);
        });
    });
});
