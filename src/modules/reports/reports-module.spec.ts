/**
 * Imports
 */

import { ReportsModule } from '@reports/reports.module';
import { RunnerService } from '@services/runner.service';
import { JsonReporter } from '@reports/reporters/json.reporter';
import { JunitReporter } from '@reports/reporters/junit.reporter';
import { DefaultReporter } from '@reports/reporters/default.reporter';
import { DefaultConfiguration } from '@constants/configuration.constant';

/**
 * Tests
 */

// A runner and a reports module for a configuration that names the reporter
const create = (reporter: string = 'default'): { runner: RunnerService; module: ReportsModule } => {
    const config = <any> { ...DefaultConfiguration, reporter };

    return { runner: new RunnerService(config), module: new ReportsModule(config) };
};

describe('ReportsModule', () => {
    let module: ReportsModule;
    let runner: RunnerService;

    beforeEach(() => {
        xJet.restoreAllMocks();

        // The default reporter prints the banner when a run starts, which these tests need not show
        xJet.spyOn(process.stdout, 'write').mockReturnValue(true);
        ({ runner, module } = create());
    });

    afterEach(() => {
        xJet.restoreAllMocks();
    });

    describe('load', () => {
        test.each(
            { name: 'default', Reporter: DefaultReporter },
            { name: 'json', Reporter: JsonReporter },
            { name: 'junit', Reporter: JunitReporter }
        )('should create the $name reporter by name', async ({ name, Reporter }: any) => {
            const { runner, module } = create(name);
            const reporter = await module.load(runner);

            expect(reporter).toBeInstanceOf(Reporter);
            expect(module.reporter).toBe(reporter);
        });
    });

    describe('the runner events it forwards', () => {
        test('should call the reporter method that matches each event', async () => {
            const reporter = <DefaultReporter> await module.load(runner);
            const calls: Array<[ string, Array<unknown> ]> = [];
            for (const method of [ 'start', 'suiteStart', 'testStart', 'testEnd', 'suiteEnd' ] as const) {
                xJet.spyOn(reporter, method).mockImplementation(<any> ((...args: Array<unknown>) => calls.push([ method, args ])));
            }

            const test = <any> { path: [], name: 't', status: 'passed', duration: 1, errors: [] };
            const result = <any> { source: 'a', tests: [], errors: [], logs: [], duration: 1, failed: false };
            runner.next({ kind: 'start', sources: [ 'a' ] });
            runner.next({ kind: 'suiteStart', source: 'a' });
            runner.next({ kind: 'testStart', source: 'a', test: { path: [ 'd' ], name: 't' } });
            runner.next({ kind: 'testEnd', source: 'a', test });
            runner.next({ kind: 'coverage', source: 'a', files: [] });
            runner.next({ kind: 'suiteEnd', result });

            expect(calls).toEqual([
                [ 'start', [[ 'a' ]]],
                [ 'suiteStart', [ 'a', undefined ]],
                [ 'testStart', [ 'a', { path: [ 'd' ], name: 't' }, undefined ]],
                [ 'testEnd', [ 'a', test, undefined ]],
                [ 'suiteEnd', [ result ]]
            ]);
        });

        test('should hand log lines to a reporter that takes them', async () => {
            const reporter = await module.load(runner);
            const log = xJet.fn();
            reporter.log = log;
            const entry = <any> { level: 'info', message: 'hi', path: [] };
            runner.next({ kind: 'log', source: 'a', entry });

            expect(log).toHaveBeenCalledWith('a', entry, undefined);
        });

        test('should hand the start and the end of each describe block to a reporter that takes them', async () => {
            const reporter = await module.load(runner);
            reporter.describeStart = xJet.fn();
            reporter.describeEnd = xJet.fn();
            runner.next({ kind: 'describeStart', source: 'a', describe: { path: [], name: 'd' }, runner: 'sandbox' });
            runner.next({ kind: 'describeEnd', source: 'a', describe: { path: [], name: 'd', duration: 3 } });

            expect(reporter.describeStart).toHaveBeenCalledWith('a', { path: [], name: 'd' }, 'sandbox');
            expect(reporter.describeEnd).toHaveBeenCalledWith('a', { path: [], name: 'd', duration: 3 }, undefined);
        });

        test('should hand the runner of a remote suite to the reporter', async () => {
            const reporter = await module.load(runner);
            const suiteStart = xJet.fn();
            reporter.suiteStart = suiteStart;
            runner.next({ kind: 'suiteStart', source: 'a', runner: 'sandbox' });

            expect(suiteStart).toHaveBeenCalledWith('a', 'sandbox');
        });

        test('should skip the events a reporter does not take', async () => {
            const { runner, module } = create('json');
            await module.load(runner);

            expect(() => runner.next({ kind: 'suiteStart', source: 'a' })).not.toThrow();
        });

        test('should forward to the newest reporter only after loading again', async () => {
            const first = <DefaultReporter> await module.load(runner);
            const start = xJet.spyOn(first, 'start').mockReturnValue(undefined);
            await module.load(runner);
            runner.next({ kind: 'start', sources: [] });

            expect(start).not.toHaveBeenCalled();
        });
    });

    describe('end', () => {
        test('should hand the summary to the reporter and wait for it', async () => {
            const reporter = await module.load(runner);
            let finished = false;
            reporter.end = xJet.fn(async () => {
                await Promise.resolve();
                finished = true;
            });
            const summary = <any> { suites: [] };
            await module.end(summary);

            expect(reporter.end).toHaveBeenCalledWith(summary);
            expect(finished).toBe(true);
        });

        test('should do nothing before a reporter is loaded', async () => {
            await expect(module.end(<any> {})).resolves.toBeUndefined();
        });
    });
});
