/**
 * Imports
 */

import { TeamcityReporter } from '@reports/reporters/teamcity.reporter';

/**
 * Tests
 */

const source = `${ process.cwd() }/src/a.spec.ts`;
const result = (name: string, status: any, path: Array<string> = [], errors: Array<any> = []): any => ({ path, name, status, duration: 4.4, errors });

describe('TeamcityReporter', () => {
    let lines: Array<string>;
    let reporter: TeamcityReporter;

    beforeEach(() => {
        lines = [];
        reporter = new TeamcityReporter(undefined, { write: (text: string) => lines.push(text.trimEnd()) });
    });

    test('should open the suite, nest the describe blocks, and report each test with its flow', () => {
        reporter.suiteStart(source);
        reporter.testEnd(source, result('adds', 'passed', [ 'math', 'sum' ]));
        reporter.testEnd(source, result('later', 'todo', [ 'math' ]));
        reporter.suiteEnd(<any> { source, tests: [], errors: [], logs: [], duration: 1, failed: false });

        const flowId = `flowId='${ source }'`;
        expect(lines).toEqual([
            `##teamcity[testSuiteStarted name='src/a.spec.ts' locationHint='file://${ source }' ${ flowId }]`,
            `##teamcity[testSuiteStarted name='math' ${ flowId }]`,
            `##teamcity[testSuiteStarted name='sum' ${ flowId }]`,
            `##teamcity[testStarted name='adds' locationHint='file://${ source }' ${ flowId }]`,
            `##teamcity[testFinished name='adds' duration='4' ${ flowId }]`,
            `##teamcity[testSuiteFinished name='sum' ${ flowId }]`,
            `##teamcity[testStarted name='later' locationHint='file://${ source }' metainfo='xjet:todo' ${ flowId }]`,
            `##teamcity[testIgnored name='later' message='TODO' ${ flowId }]`,
            `##teamcity[testFinished name='later' duration='4' ${ flowId }]`,
            `##teamcity[testSuiteFinished name='math' ${ flowId }]`,
            `##teamcity[testSuiteFinished name='src/a.spec.ts' ${ flowId }]`
        ]);
    });

    test('should report a failure with its first line as the message, and escape the values', () => {
        reporter.testEnd(source, result('it\'s [x]', 'failed', [], [{ name: 'Error', message: 'boom\nmore', frames: [] }]), 'sandbox');

        expect(lines[1]).toBe(`##teamcity[testFailed name='it|'s |[x|]' message='Error: boom' details='boom|nmore|n|nError: boom|nmore' flowId='sandbox:${ source }']`);
    });

    test('should start a test as soon as it starts, on the line of its declaration, and not start it again at its end', () => {
        reporter.testStart(source, { path: [], name: 'reads', location: { fn: '', file: source, line: 12, column: 5 } });
        reporter.testEnd(source, result('reads', 'passed'));

        expect(lines).toEqual([
            `##teamcity[testStarted name='reads' locationHint='file://${ source }:12' flowId='${ source }']`,
            `##teamcity[testFinished name='reads' duration='4' flowId='${ source }']`
        ]);
    });

    test('should send the logs of the running test to its output, and any other log as a message', () => {
        reporter.testStart(source, { path: [ 'math' ], name: 'adds' });
        reporter.log(source, <any> { level: 'info', message: 'one', path: [ 'math', 'adds' ] });
        reporter.log(source, <any> { level: 'warn', message: 'two', path: [ 'math', 'adds' ] });
        reporter.log(source, <any> { level: 'warn', message: 'hook', path: [ 'math' ] });

        expect(lines.slice(2)).toEqual([
            `##teamcity[testStdOut name='adds' out='one|n' flowId='${ source }']`,
            `##teamcity[testStdErr name='adds' out='two|n' flowId='${ source }']`,
            `##teamcity[message text='hook' status='WARNING' flowId='${ source }']`
        ]);
    });

    test('should report a failed comparison with the expected and actual values, for the diff of the IDE', () => {
        reporter.testEnd(source, result('eq', 'failed', [], [{ name: 'xJetExpectError', message: 'differ', frames: [], expected: '2', actual: '1' }]));

        expect(lines[1]).toContain('type=\'comparisonFailure\' expected=\'2\' actual=\'1\'');
    });

    test('should report suite errors as a failed test named after the file', () => {
        reporter.suiteEnd(<any> { source, tests: [], errors: [{ name: 'BuildError', message: 'bad', frames: [] }], logs: [], duration: 0, failed: true });

        expect(lines.map(line => line.split(' ')[0])).toEqual([ '##teamcity[testStarted', '##teamcity[testFailed', '##teamcity[testFinished', '##teamcity[testSuiteFinished' ]);
    });
});
