/**
 * Imports
 */

import { join } from 'path';
import { strip } from '@remotex-labs/xansi';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { cut, DefaultReporter } from '@reports/reporters/default.reporter';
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
        test('should print only the banner when the run starts', () => {
            const reporter = new DefaultReporter(DefaultConfiguration, stream);
            reporter.start([ source ]);
            reporter.suiteStart(source);
            reporter.testStart(source, { path: [ 'd' ], name: 'ok' });

            expect(write).toHaveBeenCalledTimes(1);
            expect(strip(output())).toContain('Version: ');
        });

        test('should print each suite as it ends, with its colors', () => {
            const reporter = new DefaultReporter(DefaultConfiguration, stream);
            reporter.start([ source ]);
            write.mockClear();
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
            write.mockClear();
            reporter.suiteEnd(result(true));

            expect(output()).toBe(`${ strip(formatSuite(result(true), false)) }\n`);
        });

        test('should list every test of a suite when verbose', () => {
            const reporter = new DefaultReporter({ ...DefaultConfiguration, verbose: true }, stream);
            reporter.start([ source ]);
            write.mockClear();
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
            write.mockClear();
            reporter.suiteEnd(result(true));

            expect(output()).toBe(`${ formatSuite(result(true), false) }\n`);
        });
    });

    describe('on a terminal', () => {
        let reporter: DefaultReporter;

        beforeEach(() => {
            xJet.stubEnv('CI', undefined);
            stream = { isTTY: true, columns: 80, write, on: xJet.fn(), off: xJet.fn() };
            reporter = new DefaultReporter(DefaultConfiguration, stream);
        });

        afterEach(() => {
            reporter.end(summary);
        });

        test('should draw a footer with the running suite and the progress', () => {
            reporter.start([ source ]);
            reporter.suiteStart(source);
            reporter.testStart(source, { path: [ 'd' ], name: 'ok' });
            (<any> reporter).redraw();

            const text = strip(output());
            expect(text).toContain('a.spec.ts');
            expect(text).toContain('› d › ok');
            expect(text).toContain('0/1 suites');
        });

        test('should keep the progress bar full when more suites end than the run announced', () => {
            reporter.start([ source ]);
            reporter.suiteEnd(result(true));

            expect(() => reporter.suiteEnd(result(true))).not.toThrow();
            expect(strip(output())).toContain('2/1 suites');
        });

        test('should print a finished suite above the footer and erase the footer at the end', () => {
            reporter.start([ source ]);
            reporter.suiteStart(source);
            reporter.suiteEnd(result(true));
            write.mockClear();
            reporter.end(summary);

            const text = output();
            expect(text).toContain('\x1b[J');
            expect(strip(text)).toContain('Ran all test suites.');
            expect(strip(text).trimEnd().endsWith('Ran all test suites.')).toBe(true);
        });

        test('should keep every footer line narrower than the terminal', () => {
            stream.columns = 30;
            reporter.start([ source ]);
            reporter.suiteStart(join(process.cwd(), 'a/very/long/path/to/some/deeply/nested.spec.ts'));
            write.mockClear();
            (<any> reporter).redraw();

            const lines = strip(output()).split('\n');
            for (const line of lines) expect(line.length).toBeLessThan(30);
        });

        test('should erase only the footer rows when its lines were cut, keeping the suites above', () => {
            stream.columns = 30;
            reporter.start([ source ]);
            reporter.suiteStart(join(process.cwd(), 'a/very/long/path/to/some/deeply/nested.spec.ts'));
            (<any> reporter).redraw();
            write.mockClear();
            (<any> reporter).redraw();

            // blank, running suite, blank, progress: 4 rows, so the cursor goes up 3
            expect(output().startsWith('\r\x1b[3A\x1b[J')).toBe(true);
        });
    });

    describe('cut', () => {
        test('should leave a short line as it is', () => {
            expect(cut('hello', 10)).toBe('hello');
        });

        test('should cut a long line with an ellipsis and keep its colors', () => {
            const line = cut('\x1b[31mhello world\x1b[39m', 6);

            expect(strip(line)).toBe('hello…');
            expect(line.startsWith('\x1b[31m')).toBe(true);
        });
    });
});
