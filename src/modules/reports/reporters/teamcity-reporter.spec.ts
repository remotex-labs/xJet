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
            `##teamcity[testStarted name='later' locationHint='file://${ source }' ${ flowId }]`,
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

    test('should report suite errors as a failed test named after the file', () => {
        reporter.suiteEnd(<any> { source, tests: [], errors: [{ name: 'BuildError', message: 'bad', frames: [] }], logs: [], duration: 0, failed: true });

        expect(lines.map(line => line.split(' ')[0])).toEqual([ '##teamcity[testStarted', '##teamcity[testFailed', '##teamcity[testFinished', '##teamcity[testSuiteFinished' ]);
    });
});
