/**
 * Imports
 */

import { ReportsModule } from '@reports/reports.module';
import { RunnerService } from '@services/runner.service';
import { forceInject, inject } from '@remotex-labs/xinject';
import { JsonReporter } from '@reports/reporters/json.reporter';
import { JunitReporter } from '@reports/reporters/junit.reporter';
import { DefaultReporter } from '@reports/reporters/default.reporter';
import { ConfigurationService } from '@services/configuration.service';
import { DefaultConfiguration } from '@constants/configuration.constant';

/**
 * Tests
 */

describe('ReportsModule', () => {
    let module: ReportsModule;

    const configure = (reporter: string): void => {
        inject(ConfigurationService).set({ ...DefaultConfiguration, reporter });
    };

    beforeEach(() => {
        xJet.restoreAllMocks();

        configure('default');
        forceInject(RunnerService);
        module = forceInject(ReportsModule);
    });

    afterEach(() => {
        xJet.restoreAllMocks();
        inject(ConfigurationService).set(DefaultConfiguration);
    });

    describe('load', () => {
        test.each(
            { name: 'default', Reporter: DefaultReporter },
            { name: 'json', Reporter: JsonReporter },
            { name: 'junit', Reporter: JunitReporter }
        )('should create the $name reporter by name', async ({ name, Reporter }: any) => {
            configure(name);
            const reporter = await module.load();

            expect(reporter).toBeInstanceOf(Reporter);
            expect(module.reporter).toBe(reporter);
        });
    });

    describe('the runner events it forwards', () => {
        test('should call the reporter method that matches each event', async () => {
            const reporter = <DefaultReporter> await module.load();
            const calls: Array<[ string, Array<unknown> ]> = [];
            for (const method of [ 'start', 'suiteStart', 'testStart', 'testEnd', 'suiteEnd' ] as const) {
                xJet.spyOn(reporter, method).mockImplementation(<any> ((...args: Array<unknown>) => calls.push([ method, args ])));
            }

            const test = <any> { path: [], name: 't', status: 'passed', duration: 1, errors: [] };
            const result = <any> { source: 'a', tests: [], errors: [], logs: [], duration: 1, failed: false };
            const runner = inject(RunnerService);
            runner.next({ kind: 'start', sources: [ 'a' ] });
            runner.next({ kind: 'suiteStart', source: 'a' });
            runner.next({ kind: 'testStart', source: 'a', path: [ 'd' ], name: 't' });
            runner.next({ kind: 'testEnd', source: 'a', test });
            runner.next({ kind: 'coverage', source: 'a', functions: [], mapper: <any> {} });
            runner.next({ kind: 'suiteEnd', result });

            expect(calls).toEqual([
                [ 'start', [[ 'a' ]]],
                [ 'suiteStart', [ 'a', undefined ]],
                [ 'testStart', [ 'a', [ 'd' ], 't', undefined ]],
                [ 'testEnd', [ 'a', test, undefined ]],
                [ 'suiteEnd', [ result ]]
            ]);
        });

        test('should hand log lines to a reporter that takes them', async () => {
            const reporter = await module.load();
            const log = xJet.fn();
            reporter.log = log;
            const entry = <any> { level: 'info', message: 'hi', path: [] };
            inject(RunnerService).next({ kind: 'log', source: 'a', entry });

            expect(log).toHaveBeenCalledWith('a', entry, undefined);
        });

        test('should hand the runner of a remote suite to the reporter', async () => {
            const reporter = await module.load();
            const suiteStart = xJet.fn();
            reporter.suiteStart = suiteStart;
            inject(RunnerService).next({ kind: 'suiteStart', source: 'a', runner: 'sandbox' });

            expect(suiteStart).toHaveBeenCalledWith('a', 'sandbox');
        });

        test('should skip the events a reporter does not take', async () => {
            configure('json');
            await module.load();

            expect(() => inject(RunnerService).next({ kind: 'suiteStart', source: 'a' })).not.toThrow();
        });

        test('should forward to the newest reporter only after loading again', async () => {
            const first = <DefaultReporter> await module.load();
            const start = xJet.spyOn(first, 'start').mockReturnValue(undefined);
            configure('json');
            await module.load();
            inject(RunnerService).next({ kind: 'start', sources: [] });

            expect(start).not.toHaveBeenCalled();
        });
    });

    describe('end', () => {
        test('should hand the summary to the reporter and wait for it', async () => {
            const reporter = await module.load();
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
