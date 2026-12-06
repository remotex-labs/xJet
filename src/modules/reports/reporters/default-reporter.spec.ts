/**
 * Imports
 */

import { join } from 'node:path';
import { strip } from '@remotex-labs/xansi';
import { DefaultReporter } from '@reports/reporters/default.reporter';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { formatSuite, formatSummary } from '@reports/components/format.component';

/**
 * Tests
 */

const source = join(process.cwd(), 'a.spec.ts');

const result = (failed: boolean): any => ({
    source,
    duration: 12,
    failed,
    errors: [],
    logs: [],
    tests: [
        { path: [ 'd' ], name: 'ok', status: 'passed', duration: 3, errors: [] },
        { path: [ 'd' ], name: 'bad', status: failed ? 'failed' : 'passed', duration: 4, errors: [{ name: 'Error', message: 'nope', frames: [] }] }
    ]
});

const summary: any = {
    suites: [ result(true) ],
    tests: { passed: 1, failed: 1, skipped: 0, todo: 0 },
    failedSuites: 1,
    duration: 20,
    bailed: false
};

describe('DefaultReporter', () => {
    let write: ReturnType<typeof xJet.fn>;
    let stream: any;

    const output = (): string => write.mock.calls.map(call => <string> call[0]).join('');

    beforeEach(() => {
        write = xJet.fn(() => true);
        stream = { isTTY: false, write };
        xJet.stubEnv('NO_COLOR', undefined);
    });

    afterEach(() => {
        xJet.unstubAll();
    });

    describe('without a terminal', () => {
        test('should print nothing when the run starts', () => {
            const reporter = new DefaultReporter(DefaultConfiguration, stream);
            reporter.start([ source ]);
            reporter.suiteStart(source);
            reporter.testStart(source, [ 'd' ], 'ok');

            expect(write).not.toHaveBeenCalled();
        });

        test('should print each suite as it ends, with its colors', () => {
            const reporter = new DefaultReporter(DefaultConfiguration, stream);
            reporter.start([ source ]);
            reporter.suiteEnd(result(true));

            expect(write).toHaveBeenCalledTimes(1);
            expect(output()).toBe(`${ formatSuite(result(true), false) }\n`);
            expect(strip(output())).toContain(' FAIL  a.spec.ts (12 ms)');
            expect(strip(output())).toContain('● d › bad');
        });

        test('should print without colors when NO_COLOR is set', () => {
            xJet.stubEnv('NO_COLOR', '1');
            const reporter = new DefaultReporter(DefaultConfiguration, stream);
            reporter.start([ source ]);
            reporter.suiteEnd(result(true));

            expect(output()).toBe(`${ strip(formatSuite(result(true), false)) }\n`);
        });

        test('should list every test of a suite when verbose', () => {
            const reporter = new DefaultReporter({ ...DefaultConfiguration, verbose: true }, stream);
            reporter.start([ source ]);
            reporter.suiteEnd(result(false));

            expect(strip(output())).toContain('✓ d › ok 3 ms');
        });

        test('should print the summary after a blank line when the run ends', () => {
            const reporter = new DefaultReporter(DefaultConfiguration, stream);
            reporter.start([ source ]);
            reporter.suiteEnd(result(true));
            write.mockClear();
            reporter.end(summary);

            expect(output()).toBe(`\n${ formatSummary(summary) }\n`);
            expect(strip(output())).toContain('Ran all test suites.');
        });
    });

    describe('on a terminal in CI', () => {
        test('should print each suite with its colors instead of opening the screen', () => {
            xJet.stubEnv('CI', 'true');
            const reporter = new DefaultReporter(DefaultConfiguration, <any> { isTTY: true, write });
            reporter.start([ source ]);
            reporter.suiteEnd(result(true));

            expect(output()).toBe(`${ formatSuite(result(true), false) }\n`);
        });
    });
});
