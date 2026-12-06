/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { xterm } from '@remotex-labs/xansi';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { JsonReporter, JunitReporter } from '@report/file.reporter';

/**
 * Tests
 */

const source = join(process.cwd(), 'src', 'sample.spec.ts');
const frame = { fn: 'run', file: source, line: 4, column: 9 };

const failure = { name: 'AssertionError', message: `${ xterm.red('expected <1> & "2"') }\nsecond line`, frames: [ frame ] };
const crash = { name: 'Error', message: 'In afterAll of "outer": broke\x01', frames: [{ ...frame, fn: '' }] };

function summary(): any {
    return {
        duration: 1234,
        failedSuites: 1,
        bailed: false,
        seed: 7,
        tests: { passed: 1, failed: 1, skipped: 1, todo: 1 },
        suites: [
            {
                source,
                duration: 20,
                failed: true,
                errors: [ crash ],
                logs: [{ level: 'info', message: xterm.green('hello'), path: [ 'outer' ] }],
                tests: [
                    { path: [ 'outer' ], name: 'passes <ok>', status: 'passed', duration: 5, errors: [], location: frame },
                    { path: [ 'outer' ], name: 'fails', status: 'failed', duration: 6, errors: [ failure ] },
                    { path: [], name: 'skipped', status: 'skipped', duration: 0, errors: [] },
                    { path: [], name: 'later', status: 'todo', duration: 0, errors: [] }
                ]
            }
        ]
    };
}

describe('JsonReporter', () => {
    let folder: string;

    beforeEach(() => {
        folder = mkdtempSync(join(tmpdir(), 'xjet-json-'));
    });

    afterEach(() => {
        xJet.restoreAllMocks();
        rmSync(folder, { recursive: true, force: true });
    });

    test('should write the summary to the output file, creating its folder', () => {
        const outputFile = join(folder, 'nested', 'report.json');
        new JsonReporter(<any> { outputFile }).end(summary());
        const report = JSON.parse(readFileSync(outputFile, 'utf8'));

        expect(report.tests).toEqual({ passed: 1, failed: 1, skipped: 1, todo: 1 });
        expect(report.seed).toBe(7);
        expect(report.suites[0].file).toBe(join('src', 'sample.spec.ts'));
        expect(report.suites[0].source).toBe(source);
    });

    test('should flatten errors into plain text and strip the colors of logs', () => {
        const outputFile = join(folder, 'report.json');
        new JsonReporter(<any> { outputFile }).end(summary());
        const [ suite ] = JSON.parse(readFileSync(outputFile, 'utf8')).suites;

        expect(suite.logs[0].message).toBe('hello');
        expect(suite.tests[1].errors).toEqual([ `AssertionError: expected <1> & "2"\nsecond line\n    at run (${ join('src', 'sample.spec.ts') }:4:9)` ]);
        expect(suite.errors[0]).toContain(`\n    at ${ join('src', 'sample.spec.ts') }:4:9`);
    });

    test('should print to stdout without an output file', () => {
        const write = xJet.spyOn(process.stdout, 'write').mockReturnValue(true);
        new JsonReporter(<any> {}).end(summary());

        expect(write).toHaveBeenCalledTimes(1);
        const text = <string> write.mock.calls[0][0];
        expect(text.endsWith('\n')).toBe(true);
        expect(JSON.parse(text).failedSuites).toBe(1);
    });
});

describe('JunitReporter', () => {
    let folder: string;
    let xml: string;

    beforeEach(() => {
        folder = mkdtempSync(join(tmpdir(), 'xjet-junit-'));
        const outputFile = join(folder, 'junit.xml');
        new JunitReporter(<any> { outputFile }).end(summary());
        xml = readFileSync(outputFile, 'utf8');
    });

    afterEach(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    test('should open with one testsuites root that counts every test and suite error', () => {
        const lines = xml.split('\n');

        expect(lines[0]).toBe('<?xml version="1.0" encoding="UTF-8"?>');
        expect(lines[1]).toBe('<testsuites name="xJet" tests="5" failures="1" errors="1" skipped="2" time="1.234">');
        expect(lines[lines.length - 1]).toBe('</testsuites>');
    });

    test('should write a testsuite per spec with its own counts', () => {
        const file = join('src', 'sample.spec.ts');

        expect(xml).toContain(`<testsuite name="${ file }" file="${ file }" tests="5" failures="1" errors="1" skipped="2" time="0.020">`);
    });

    test('should escape names and give a passed test a self-closing case with its line', () => {
        expect(xml).toContain('name="passes &lt;ok&gt;"');
        expect(xml).toMatch(/<testcase classname="[^"]+ › outer" name="passes &lt;ok&gt;" file="[^"]+" line="4" time="0.005" \/>/);
    });

    test('should write a failure with the first plain line as its message', () => {
        expect(xml).toContain('<failure message="AssertionError: expected &lt;1&gt; &amp; &quot;2&quot;" type="AssertionError">');
        expect(xml).not.toContain('\x1b[');
    });

    test('should mark skipped and todo tests', () => {
        expect(xml).toContain('<skipped message="Skipped" />');
        expect(xml).toContain('<skipped message="TODO" />');
    });

    test('should report a suite error as an error case and drop the characters XML forbids', () => {
        expect(xml).toContain('<error message="Error: In afterAll of &quot;outer&quot;: broke" type="Error">');
        expect(xml).not.toContain('\x01');
    });
});
