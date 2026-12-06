/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FileCoverageInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { strip, xterm } from '@remotex-labs/xansi';
import { forceInject } from '@remotex-labs/xinject';
import { CollectorService } from '@coverage/services/collector.service';
import { color, textReport, uncovered } from '@coverage/reports/text.report';

/**
 * Tests
 */

const cwd = '/project';

const entry = (file: string, lines: Array<[ number, number ]>, functions: Array<number> = [], branches: Array<number> = []): FileCoverageInterface => ({
    file,
    lines: new Map(lines),
    functions: new Map(functions.map((count, index) => [ `${ index + 1 }:1`, { name: `f${ index }`, line: index + 1, column: 1, count }])),
    branches: new Map(branches.map((count, index) => [ `${ index + 1 }:2`, { line: index + 1, column: 2, count }]))
});

const collect = (...files: Array<FileCoverageInterface>): CollectorService => {
    const collector = forceInject(CollectorService, cwd);
    for (const file of files) collector.files.set(file.file, file);

    return collector;
};

const math = (): FileCoverageInterface =>
    entry(`${ cwd }/src/math.ts`, [[ 1, 1 ], [ 2, 1 ], [ 3, 1 ], [ 4, 1 ], [ 5, 1 ], [ 6, 1 ], [ 7, 1 ], [ 8, 0 ]], [ 1 ], [ 1, 0 ]);

const project = (): CollectorService => collect(
    entry(`${ cwd }/src/a.ts`, [[ 1, 1 ], [ 2, 0 ], [ 3, 0 ], [ 4, 0 ], [ 5, 1 ], [ 6, 0 ]], [ 1, 0 ], [ 1 ]),
    entry(`${ cwd }/src/b.ts`, [[ 1, 1 ]]),
    entry(`${ cwd }/root.ts`, [[ 1, 0 ]]),
    entry(`${ cwd }/lib/empty.ts`, [])
);

const table = (collector: CollectorService, options: object = {}): Array<string> =>
    strip(textReport(collector, { maxCols: 1, ...options }, cwd)).split('\n');

const cells = (line: string): Array<string> => line.split('|').map(cell => cell.trim());

describe('textReport', () => {
    test('should lay the table out as Jest does', () => {
        const lines = table(collect(math()));

        expect(lines).toHaveLength(7);
        expect([ lines[1], ...lines.slice(3, 6) ]).toEqual([
            'File      | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s ',
            'All files |    87.5 |       50 |     100 |    87.5 |                   ',
            ' src      |    87.5 |       50 |     100 |    87.5 |                   ',
            '  math.ts |    87.5 |       50 |     100 |    87.5 | 8                 '
        ]);
        expect(lines[0]).toMatch(/^-{10}\|-{9}\|-{10}\|-{9}\|-{9}\|-+$/);
        expect(lines[2]).toBe(lines[0]);
        expect(lines[6]).toBe(lines[0]);
    });

    // Known bug: the last rule segment is missingWidth + 1 dashes, one short of the rows (Istanbul draws missingWidth + 2)
    test('should draw each rule as wide as the rows, as Jest does', () => {
        const lines = table(collect(math()));

        expect(lines[0]).toBe('----------|---------|----------|---------|---------|-------------------');
        expect(lines[0]).toHaveLength(lines[1].length);
    });

    test('should list All files first, then each folder sorted with its files under it', () => {
        const names = table(project()).slice(3, -1).map(line => line.split('|')[0].trimEnd());

        expect(names).toEqual([ 'All files', ' root.ts', ' lib', '  empty.ts', ' src', '  a.ts', '  b.ts' ]);
    });

    test('should give a folder row the sum of its files', () => {
        const rows = table(project()).slice(3, -1).map(cells);

        expect(rows.find(row => row[0] === 'src')).toEqual([ 'src', '42.85', '100', '50', '42.85', '' ]);
    });

    test('should give the All files row the totals of the run', () => {
        expect(cells(table(project())[3])).toEqual([ 'All files', '37.5', '100', '50', '37.5', '' ]);
    });

    test('should print the uncovered lines of a file as ranges', () => {
        const rows = table(project()).slice(3, -1).map(cells);

        expect(rows.find(row => row[0] === 'a.ts')).toEqual([ 'a.ts', '33.33', '100', '50', '33.33', '2-4,6' ]);
        expect(rows.find(row => row[0] === 'root.ts')).toEqual([ 'root.ts', '0', '100', '100', '0', '1' ]);
    });

    test('should report 100 for a file with nothing to cover', () => {
        const rows = table(project()).slice(3, -1).map(cells);

        expect(rows.find(row => row[0] === 'empty.ts')).toEqual([ 'empty.ts', '100', '100', '100', '100', '' ]);
    });

    test('should leave out the fully covered files and their empty folders with skipFull', () => {
        const names = table(project(), { skipFull: true }).slice(3, -1).map(line => line.split('|')[0].trim());

        expect(names).toEqual([ 'All files', 'root.ts', 'src', 'a.ts' ]);
    });

    test('should leave out the files with nothing to cover with skipEmpty', () => {
        const names = table(project(), { skipEmpty: true }).slice(3, -1).map(line => line.split('|')[0].trim());

        expect(names).toEqual([ 'All files', 'root.ts', 'src', 'a.ts', 'b.ts' ]);
    });

    test('should keep the skipped files in the All files row', () => {
        expect(cells(table(project(), { skipFull: true, skipEmpty: true })[3])).toEqual([ 'All files', '37.5', '100', '50', '37.5', '' ]);
    });

    test('should print only the All files row at 100 for an empty run', () => {
        const lines = table(collect());

        expect(lines).toHaveLength(5);
        expect(cells(lines[3])).toEqual([ 'All files', '100', '100', '100', '100', '' ]);
    });

    test('should widen the uncovered column to fill maxCols', () => {
        const lines = table(collect(math()), { maxCols: 80 });

        expect(lines[1]).toHaveLength(80);
        expect(lines[1].endsWith(`${ 'Uncovered Line #s'.padEnd(26) } `)).toBe(true);
    });

    test('should keep the end of uncovered lines that do not fit, after ..., as Istanbul does', () => {
        const lines: Array<[ number, number ]> = Array.from({ length: 40 }, (_, index) => [ index * 2 + 1, 0 ]);
        const row = table(collect(entry(`${ cwd }/a.ts`, lines)))[4];
        const missing = row.slice(row.lastIndexOf('| ') + 2).trimEnd();

        expect(missing).toBe('...71,73,75,77,79');
    });

    test('should fit the table to the terminal width without maxCols', () => {
        const columns = process.stdout.columns;
        process.stdout.columns = 120;

        try {
            const lines = strip(textReport(collect(math()), {}, cwd)).split('\n');

            expect(lines[1]).toHaveLength(120);
        } finally {
            process.stdout.columns = columns;
        }
    });

    test('should make paths relative to the working folder by default', () => {
        const collector = forceInject(CollectorService, process.cwd());
        collector.files.set(`${ process.cwd() }/src/x.ts`, entry(`${ process.cwd() }/src/x.ts`, [[ 1, 1 ]]));
        const names = strip(textReport(collector, { maxCols: 1 })).split('\n').slice(3, -1).map(line => line.split('|')[0].trimEnd());

        expect(names).toEqual([ 'All files', ' src', '  x.ts' ]);
    });

    test('should color each percentage by its watermark and the uncovered lines red', () => {
        const text = textReport(collect(math()), { maxCols: 1 }, cwd);

        expect(text).toContain(xterm.yellow('      50'));
        expect(text).toContain(xterm.green('   87.5'));
        expect(text).toContain(xterm.green('  math.ts'));
        expect(text).toContain(xterm.red('8'.padEnd(17)));
    });
});

describe('color', () => {
    test.each`
        value    | name
        ${ 100 } | ${ 'green' }
        ${ 80 }  | ${ 'green' }
        ${ 79 }  | ${ 'yellow' }
        ${ 50 }  | ${ 'yellow' }
        ${ 49 }  | ${ 'red' }
        ${ 0 }   | ${ 'red' }
    `('should color $value percent $name', ({ value, name }: any) => {
        expect(color(value, 'x')).toBe((<any> xterm)[name]('x'));
    });
});

describe('uncovered', () => {
    test.each(
        { case: 'no line that never ran', lines: [[ 1, 1 ], [ 2, 3 ]], expected: '' },
        { case: 'a single line', lines: [[ 1, 1 ], [ 2, 0 ]], expected: '2' },
        { case: 'a run of lines', lines: [[ 3, 0 ], [ 4, 0 ], [ 5, 0 ]], expected: '3-5' },
        { case: 'runs and single lines', lines: [[ 3, 0 ], [ 4, 0 ], [ 5, 0 ], [ 7, 1 ], [ 9, 0 ]], expected: '3-5,9' },
        { case: 'lines stored out of order', lines: [[ 9, 0 ], [ 2, 0 ], [ 1, 0 ]], expected: '1-2,9' }
    )('should list $case', ({ lines, expected }: any) => {
        expect(uncovered(entry('/a.ts', lines))).toBe(expected);
    });
});
