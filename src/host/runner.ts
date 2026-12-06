/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BuiltSuiteInterface } from '@host/transform';
import type { ConfigInterface } from '@config/interfaces/config.interface';
import type { LogLevelOptionType } from '@config/interfaces/config.interface';
import type { ReporterInterface, SuiteResultInterface, SummaryInterface } from '@report/interfaces/reporter.interface';
import type { ErrorPayloadInterface, WorkerEventType, WorkerOptionsInterface } from '@events/interfaces/events.interface';

/**
 * Imports
 */

import { SourceMapper } from '@host/stack';
import { Worker } from 'node:worker_threads';

/**
 * Receives the raw V8 coverage of one suite.
 *
 * @since 2.0.0
 */

export type CoverageSinkType = (functions: Array<unknown>, mapper: SourceMapper) => void;

/**
 * The rank of each log level; a line prints when its rank is at most the configured one.
 *
 * @since 2.0.0
 */

const LEVELS: Record<LogLevelOptionType, number> = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };

/**
 * Runs one built suite in a fresh worker thread.
 *
 * @param suite - The built suite
 * @param config - The configuration of the run
 * @param reporter - The reporter that receives the progress
 * @param coverage - Receives the raw coverage when coverage is on
 * @param signal - Aborts the suite, used by `bail`
 * @returns The suite result
 *
 * @remarks
 * A fresh worker per suite gives every suite clean globals, clean module state, and real `globalThis`,
 * and a crash or an endless loop in one suite cannot take the others down.
 *
 * @since 2.0.0
 */

function runOne(
    suite: BuiltSuiteInterface, config: ConfigInterface, reporter: ReporterInterface,
    coverage: CoverageSinkType | undefined, signal: AbortSignal
): Promise<SuiteResultInterface> {
    const mapper = new SourceMapper(suite.script, config.verbose);
    const result: SuiteResultInterface = { source: suite.source, tests: [], errors: [], logs: [], duration: 0, failed: false };
    const level = LEVELS[config.logLevel] ?? LEVELS.info;

    const finish = (errors: Array<ErrorPayloadInterface>): SuiteResultInterface => {
        result.errors.push(...errors.map(error => mapper.resolve(error)));
        result.failed = result.errors.length > 0 || result.tests.some(test => test.status === 'failed');
        reporter.suiteEnd?.(result);

        return result;
    };

    reporter.suiteStart?.(suite.source);
    if (suite.error) return Promise.resolve(finish([ suite.error ]));

    const workerData: WorkerOptionsInterface = {
        script: suite.script,
        source: suite.source,
        timeout: config.timeout,
        bail: config.bail,
        filter: config.filter,
        exact: config.exact,
        seed: config.seed,
        mocks: { clear: config.clearMocks, reset: config.resetMocks, restore: config.restoreMocks },
        coverage: config.coverage.enabled
    };

    return new Promise(done => {
        const worker = new Worker(new URL('./worker.js', import.meta.url), { workerData, stdout: false, stderr: false });
        let settled = false;
        const settle = (errors: Array<ErrorPayloadInterface>): void => {
            if (settled) return;
            settled = true;
            signal.removeEventListener('abort', abort);
            done(finish(errors));
        };

        const abort = (): void => {
            worker.terminate();
            settle([]);
        };

        signal.addEventListener('abort', abort, { once: true });
        worker.on('error', (error: Error) => settle([{ name: error.name, message: error.message, stack: error.stack }]));
        worker.on('exit', code => settle(code === 0 ? [] : [{ name: 'Error', message: `The worker exited with code ${ code } before the suite finished.` }]));
        worker.on('message', (event: WorkerEventType) => {
            switch (event.kind) {
                case 'start':
                    reporter.testStart?.(suite.source, event.path, event.name);
                    break;
                case 'test': {
                    const test = {
                        path: event.path,
                        name: event.name,
                        status: event.status,
                        duration: event.duration,
                        errors: event.errors.map(error => mapper.resolve(error)),
                        location: event.location && mapper.position(event.location)
                    };

                    result.tests.push(test);
                    reporter.testEnd?.(suite.source, test);
                    break;
                }
                case 'describe':
                    result.errors.push(...event.errors.map(error => mapper.resolve({
                        ...error, message: `In afterAll of "${ event.path.join(' > ') || 'the suite' }": ${ error.message }`
                    })));
                    break;
                case 'log': {
                    if (LEVELS[event.level] > level) break;
                    const entry = { level: event.level, message: event.message, path: event.path, location: event.location && mapper.position(event.location) };
                    result.logs.push(entry);
                    reporter.log?.(suite.source, entry);
                    break;
                }
                case 'done':
                    result.duration = event.duration;
                    if (event.coverage && coverage) coverage(event.coverage, mapper);
                    settle(event.errors);
                    worker.terminate();
                    break;
            }
        });
    });
}

/**
 * Runs the built suites, `parallel` at a time, and reports them.
 *
 * @param suites - The built suites
 * @param config - The configuration of the run
 * @param reporter - The reporter that receives the progress
 * @param coverage - Receives the raw coverage of each suite when coverage is on
 * @returns The summary of the run
 *
 * @remarks
 * With `bail`, the first failed suite stops the run: suites that have not started are left out,
 * and running ones are terminated.
 *
 * @since 2.0.0
 */

export async function runSuites(
    suites: Array<BuiltSuiteInterface>, config: ConfigInterface, reporter: ReporterInterface, coverage?: CoverageSinkType
): Promise<SummaryInterface> {
    const start = performance.now();
    const controller = new AbortController();
    const results: Array<SuiteResultInterface> = [];
    let next = 0;

    reporter.start?.(suites.map(suite => suite.source));

    const lane = async (): Promise<void> => {
        while (next < suites.length && !controller.signal.aborted) {
            const result = await runOne(suites[next++], config, reporter, coverage, controller.signal);
            results.push(result);
            if (result.failed && config.bail) controller.abort();
        }
    };

    await Promise.all(Array.from({ length: Math.min(config.parallel, suites.length) }, lane));

    const tests = { passed: 0, failed: 0, skipped: 0, todo: 0 };
    for (const result of results) for (const test of result.tests) tests[test.status]++;

    const summary: SummaryInterface = {
        suites: results,
        tests,
        failedSuites: results.filter(result => result.failed).length,
        duration: performance.now() - start,
        seed: config.randomize ? config.seed : undefined,
        bailed: controller.signal.aborted
    };

    await reporter.end?.(summary);

    return summary;
}
