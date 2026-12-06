/**
 * Imports
 */

import { forceInject } from '@remotex-labs/xinject';
import { coberturaReport } from '@coverage/reports/cobertura.report';
import { CollectorService } from '@coverage/services/collector.service';

/**
 * Tests
 */

const cwd = '/project';

const add = (
    collector: CollectorService, file: string, lines: Array<[ number, number ]>, functions: Array<[ string, number, number ]> = [], branches: Array<[ number, number ]> = []
): void => {
    collector.files.set(file, {
        file,
        lines: new Map(lines),
        functions: new Map(functions.map(([ name, line, count ]) => [ `${ line }:1`, { name, line, column: 1, count }])),
        branches: new Map(branches.map(([ line, count ], index) => [ `${ line }:${ index }`, { line, column: index, count }]))
    });
};

describe('coberturaReport', () => {
    let collector: CollectorService;

    beforeEach(() => {
        collector = forceInject(CollectorService, cwd);
    });

    test('should write the whole document with a package per folder and a class per file', () => {
        add(collector, `${ cwd }/src/a.ts`, [[ 3, 2 ], [ 1, 1 ], [ 2, 0 ]], [[ 'f', 1, 1 ]], [[ 2, 0 ], [ 2, 3 ]]);
        add(collector, `${ cwd }/root.ts`, [[ 1, 1 ]]);

        expect(coberturaReport(collector, cwd, 1000)).toBe([
            '<?xml version="1.0" ?>',
            '<!DOCTYPE coverage SYSTEM "http://cobertura.sourceforge.net/xml/coverage-04.dtd">',
            '<coverage lines-valid="4" lines-covered="3" line-rate="0.75" branches-valid="2" branches-covered="1" branch-rate="0.5"'
            + ' timestamp="1000" complexity="0" version="0.1">',
            '  <sources>',
            '    <source>/project</source>',
            '  </sources>',
            '  <packages>',
            '    <package name="main" line-rate="1" branch-rate="1">',
            '      <classes>',
            '        <class name="root.ts" filename="root.ts" line-rate="1" branch-rate="1">',
            '          <methods>',
            '          </methods>',
            '          <lines>',
            '            <line number="1" hits="1" branch="false"/>',
            '          </lines>',
            '        </class>',
            '      </classes>',
            '    </package>',
            '    <package name="src" line-rate="0.6667" branch-rate="0.5">',
            '      <classes>',
            '        <class name="a.ts" filename="src/a.ts" line-rate="0.6667" branch-rate="0.5">',
            '          <methods>',
            '            <method name="f" hits="1" signature="()V">',
            '              <lines><line number="1" hits="1"/></lines>',
            '            </method>',
            '          </methods>',
            '          <lines>',
            '            <line number="1" hits="1" branch="false"/>',
            '            <line number="2" hits="0" branch="true" condition-coverage="50% (1/2)"/>',
            '            <line number="3" hits="2" branch="false"/>',
            '          </lines>',
            '        </class>',
            '      </classes>',
            '    </package>',
            '  </packages>',
            '</coverage>',
            ''
        ].join('\n'));
    });

    test('should name a nested folder package with dots', () => {
        add(collector, `${ cwd }/src/deep/b.ts`, [[ 1, 1 ]]);
        add(collector, `${ cwd }/src/deep/a.ts`, [[ 1, 0 ]]);
        const lines = coberturaReport(collector, cwd, 1).split('\n').map(line => line.trim());

        expect(lines.filter(line => line.startsWith('<package '))).toEqual([ '<package name="src.deep" line-rate="0.5" branch-rate="1">' ]);
        expect(lines.filter(line => line.startsWith('<class ')).map(line => line.match(/filename="([^"]+)"/)![1])).toEqual([ 'src/deep/a.ts', 'src/deep/b.ts' ]);
    });

    test('should report rates of 1 when there is nothing to cover', () => {
        expect(coberturaReport(collector, cwd, 1).split('\n')[2]).toBe(
            '<coverage lines-valid="0" lines-covered="0" line-rate="1" branches-valid="0" branches-covered="0" branch-rate="1" timestamp="1" complexity="0" version="0.1">'
        );
    });

    test('should round the condition coverage of a line to a whole percent', () => {
        add(collector, `${ cwd }/a.ts`, [[ 4, 1 ]], [], [[ 4, 1 ], [ 4, 0 ], [ 4, 0 ]]);

        expect(coberturaReport(collector, cwd, 1)).toContain('<line number="4" hits="1" branch="true" condition-coverage="33% (1/3)"/>');
    });

    test('should escape the names it writes as attributes', () => {
        add(collector, `${ cwd }/a&b.ts`, [[ 1, 1 ]], [[ '<f>', 1, 1 ]]);
        const report = coberturaReport(collector, cwd, 1);

        expect(report).toContain('<class name="a&amp;b.ts" filename="a&amp;b.ts"');
        expect(report).toContain('<method name="&lt;f&gt;" hits="1" signature="()V">');
    });

    test('should default to the working folder and the current time', () => {
        const before = Date.now();
        const report = coberturaReport(collector);
        const timestamp = Number(report.match(/timestamp="(\d+)"/)![1]);

        expect(report).toContain(`<source>${ process.cwd() }</source>`);
        expect(timestamp).toBeGreaterThanOrEqual(before);
        expect(timestamp).toBeLessThanOrEqual(Date.now());
    });
});
