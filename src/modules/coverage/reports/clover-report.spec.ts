/**
 * Imports
 */

import { forceInject } from '@remotex-labs/xinject';
import { cloverReport } from '@coverage/reports/clover.report';
import { CollectorService } from '@coverage/services/collector.service';

/**
 * Tests
 */

const cwd = '/outside/project';

const add = (collector: CollectorService, file: string, lines: Array<[ number, number ]>, branches: Array<[ number, number ]> = []): void => {
    collector.files.set(file, {
        file,
        lines: new Map(lines),
        functions: new Map([[ '1:1', { name: 'f', line: 1, column: 1, count: 1 }]]),
        branches: new Map(branches.map(([ line, count ], index) => [ `${ line }:${ index }`, { line, column: index, count }]))
    });
};

describe('cloverReport', () => {
    let collector: CollectorService;

    beforeEach(() => {
        collector = forceInject(CollectorService, cwd);
    });

    test('should open with the XML declaration and close the coverage element', () => {
        const lines = cloverReport(collector, cwd, 1000).split('\n');

        expect(lines[0]).toBe('<?xml version="1.0" encoding="UTF-8"?>');
        expect(lines[1]).toBe('<coverage generated="1000" clover="3.2.0">');
        expect(lines[2]).toBe('  <project timestamp="1000" name="All files">');
        expect(lines.slice(-3)).toEqual([ '  </project>', '</coverage>', '' ]);
    });

    test('should write the project metrics with the element, package, and file counts', () => {
        add(collector, `${ cwd }/src/a.ts`, [[ 1, 1 ], [ 2, 0 ]], [[ 2, 0 ]]);
        add(collector, `${ cwd }/lib/b.ts`, [[ 1, 1 ]]);

        expect(cloverReport(collector, cwd, 1).split('\n')[3]).toBe(
            '    <metrics statements="3" coveredstatements="2" conditionals="1" coveredconditionals="0" methods="2" coveredmethods="2"'
            + ' elements="6" coveredelements="4" complexity="0" loc="3" ncloc="3" packages="2" files="2" classes="2"/>'
        );
    });

    test('should group the files into packages named by their dotted folder, sorted by path', () => {
        add(collector, `${ cwd }/src/deep/b.ts`, [[ 1, 1 ]]);
        add(collector, `${ cwd }/src/deep/a.ts`, [[ 1, 0 ]]);
        const lines = cloverReport(collector, cwd, 1).split('\n');

        expect(lines[4]).toBe('    <package name="src.deep">');
        expect(lines[5]).toBe('      <metrics statements="2" coveredstatements="1" conditionals="0" coveredconditionals="0" methods="2" coveredmethods="2"/>');
        expect(lines[6]).toBe(`      <file name="a.ts" path="${ cwd }/src/deep/a.ts">`);
        expect(lines.filter(line => line.includes('<file ')).map(line => line.trim())).toEqual([
            `<file name="a.ts" path="${ cwd }/src/deep/a.ts">`,
            `<file name="b.ts" path="${ cwd }/src/deep/b.ts">`
        ]);
        expect(lines.filter(line => line.includes('</package>'))).toHaveLength(1);
    });

    test('should write a line element per line, marking lines with branches as conditionals', () => {
        add(collector, `${ cwd }/src/a.ts`, [[ 3, 0 ], [ 1, 4 ]], [[ 3, 0 ], [ 3, 2 ]]);
        const lines = cloverReport(collector, cwd, 1).split('\n').map(line => line.trim()).filter(line => line.startsWith('<line'));

        expect(lines).toEqual([
            '<line num="1" count="4" type="stmt"/>',
            '<line num="3" count="0" type="cond" truecount="1" falsecount="1"/>'
        ]);
    });

    test('should leave files in the project folder outside any package', () => {
        add(collector, `${ cwd }/a.ts`, [[ 1, 1 ]]);
        const lines = cloverReport(collector, cwd, 1).split('\n');

        expect(lines[4]).toBe(`    <file name="a.ts" path="${ cwd }/a.ts">`);
        expect(lines.some(line => line.includes('<package'))).toBe(false);
    });

    test('should escape the paths it writes as attributes', () => {
        add(collector, `${ cwd }/a&b.ts`, [[ 1, 1 ]]);

        expect(cloverReport(collector, cwd, 1)).toContain(`<file name="a&amp;b.ts" path="${ cwd }/a&amp;b.ts">`);
    });
});
