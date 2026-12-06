/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BuiltSuiteInterface } from '@services/interfaces/transpiler-service.interface';
import type { LogLevelOptionType, TestRunnerInterface } from '@interfaces/configuration.interface';
import type { ErrorPayloadInterface, WorkerEventType, WorkerOptionsInterface } from '@interfaces/events.interface';
import type { RunnerEventType, SuiteResultInterface, SummaryInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { Subject } from '@remotex-labs/xobservable';
import { SourceMapper } from '@providers/stack.provider';
import { Injectable, inject } from '@remotex-labs/xinject';
import { decodeMessage } from '@components/protocol.component';
import { ConfigurationService } from '@services/configuration.service';

/**
 * The rank of each log level; a line passes when its rank is at most the configured one.
 *
 * @since 2.0.0
 */

const LEVELS: Record<LogLevelOptionType, number> = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };

/**
 * One suite that runs, and the runner that runs it, if remote.
 *
 * @since 2.0.0
 */

interface JobInterface {
    suite: BuiltSuiteInterface;
    runner?: TestRunnerInterface;
}

/**
 * Turns the events of one running suite into its result and into runner events.
 *
 * @since 2.0.0
 */

interface SessionInterface {
    result: SuiteResultInterface;
    handle(event: WorkerEventType): void;
    finish(errors: Array<ErrorPayloadInterface>): SuiteResultInterface;
}

/**
 * Runs built suites, in local worker threads or on remote runners, and streams what happens as {@link RunnerEventType} events.
 *
 * @remarks
 * Locally, each suite runs in a fresh worker, so every suite gets clean globals, clean module state, and the real `globalThis`,
 * and a crash or an endless loop in one suite cannot take the others down.
 * With `testRunners` configured, every suite runs once on every runner instead,
 * sent as one script: the remote runtime, the bundled spec, and a call that starts it.
 * Up to `parallel` suites run at the same time.
 * Reporters and the coverage module subscribe to the service instead of being passed in.
 *
 * @example
 * ```ts
 * const runner = inject(RunnerService);
 * runner.subscribe(event => event.kind === 'suiteEnd' && console.log(event.result.source));
 * const summary = await runner.run(suites);
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class RunnerService extends Subject<RunnerEventType> {
    /**
     * The configuration of the run.
     *
     * @since 2.0.0
     */

    private readonly config = inject(ConfigurationService);

    /**
     * The remote suites that wait for events, by suite id.
     *
     * @since 2.0.0
     */

    private readonly pending = new Map<string, (event: WorkerEventType) => void>();

    /**
     * The remote runtime, read once.
     *
     * @since 2.0.0
     */

    private runtime?: string;

    /**
     * Runs the suites, `parallel` at a time.
     *
     * @param suites - The built suites
     * @returns The summary of the run
     *
     * @remarks
     * With `bail`, the first failed suite stops the run: suites that have not started are left out,
     * and running ones are stopped.
     * Remote runners connect before the first suite and disconnect after the last;
     * a runner that cannot connect fails each of its suites with the reason.
     *
     * @since 2.0.0
     */

    async run(suites: Array<BuiltSuiteInterface>): Promise<SummaryInterface> {
        const config = this.config.getValue();
        const runners = config.testRunners ?? [];
        const start = performance.now();
        const controller = new AbortController();
        const results: Array<SuiteResultInterface> = [];
        const failures = new Map<TestRunnerInterface, ErrorPayloadInterface>();
        const jobs: Array<JobInterface> = runners.length
            ? runners.flatMap(runner => suites.map(suite => ({ suite, runner })))
            : suites.map(suite => ({ suite }));

        await Promise.all(runners.map(async runner => {
            const error = await this.connect(runner);
            if (error) failures.set(runner, error);
        }));

        this.next({ kind: 'start', sources: suites.map(suite => suite.source) });

        let next = 0;
        const lane = async (): Promise<void> => {
            while (next < jobs.length && !controller.signal.aborted) {
                const { suite, runner } = jobs[next++];
                const failure = runner && failures.get(runner);
                const result = failure
                    ? this.session(suite, runner).finish([ failure ])
                    : runner ? await this.runRemote(suite, runner, controller.signal) : await this.runLocal(suite, controller.signal);

                results.push(result);
                if (result.failed && config.bail) controller.abort();
            }
        };

        try {
            await Promise.all(Array.from({ length: Math.min(config.parallel, jobs.length) }, lane));
        } finally {
            await Promise.all(runners.map(async runner => {
                try {
                    await runner.disconnect?.();
                } catch {
                    // A runner that fails to close has nothing left to report
                }
            }));
        }

        const tests = { passed: 0, failed: 0, skipped: 0, todo: 0 };
        for (const result of results) for (const test of result.tests) tests[test.status]++;

        return {
            suites: results,
            tests,
            failedSuites: results.filter(result => result.failed).length,
            duration: performance.now() - start,
            seed: config.randomize ? config.seed : undefined,
            bailed: controller.signal.aborted
        };
    }

    /**
     * Builds the options that the runtime of a suite receives.
     *
     * @param suite - The built suite
     * @param coverage - Whether to collect coverage
     * @returns The options
     *
     * @since 2.0.0
     */

    private options(suite: BuiltSuiteInterface, coverage: boolean): WorkerOptionsInterface {
        const config = this.config.getValue();

        return {
            script: suite.script,
            source: suite.source,
            timeout: config.timeout,
            bail: config.bail,
            filter: config.filter,
            exact: config.exact,
            seed: config.seed,
            mocks: { clear: config.clearMocks, reset: config.resetMocks, restore: config.restoreMocks },
            coverage
        };
    }

    /**
     * Starts the result of a suite and the handling of its events.
     *
     * @param suite - The built suite
     * @param runner - The remote runner, `undefined` for a local run
     * @param offset - The lines that run before the bundled spec, such as the remote runtime
     * @returns The session of the suite
     *
     * @since 2.0.0
     */

    private session(suite: BuiltSuiteInterface, runner?: TestRunnerInterface, offset: number = 0): SessionInterface {
        const config = this.config.getValue();
        const level = LEVELS[config.logLevel] ?? LEVELS.info;
        const source = suite.source;
        const name = runner?.name;
        const resolver = new SourceMapper(suite.script, config.verbose, offset);
        const result: SuiteResultInterface = { source, runner: name, tests: [], errors: [], logs: [], duration: 0, failed: false };

        this.next({ kind: 'suiteStart', source, runner: name });

        return {
            result,
            handle: (event: WorkerEventType): void => {
                switch (event.kind) {
                    case 'start':
                        this.next({ kind: 'testStart', source, path: event.path, name: event.name, runner: name });
                        break;
                    case 'test': {
                        const test = {
                            path: event.path,
                            name: event.name,
                            status: event.status,
                            duration: event.duration,
                            errors: event.errors.map(error => resolver.resolve(error)),
                            location: event.location && resolver.position(event.location)
                        };

                        result.tests.push(test);
                        this.next({ kind: 'testEnd', source, test, runner: name });
                        break;
                    }
                    case 'describe':
                        result.errors.push(...event.errors.map(error => resolver.resolve({
                            ...error, message: `In afterAll of "${ event.path.join(' > ') || 'the suite' }": ${ error.message }`
                        })));
                        break;
                    case 'log': {
                        if (LEVELS[event.level] > level) break;
                        const entry = { level: event.level, message: event.message, path: event.path, location: event.location && resolver.position(event.location) };
                        result.logs.push(entry);
                        this.next({ kind: 'log', source, entry, runner: name });
                        break;
                    }
                    case 'done':
                        result.duration = event.duration;
                        if (event.coverage) this.next({ kind: 'coverage', source, functions: event.coverage, mapper: resolver });
                        break;
                }
            },
            finish: (errors: Array<ErrorPayloadInterface>): SuiteResultInterface => {
                result.errors.push(...errors.map(error => resolver.resolve(error)));
                result.failed = result.errors.length > 0 || result.tests.some(test => test.status === 'failed');
                this.next({ kind: 'suiteEnd', result });

                return result;
            }
        };
    }

    /**
     * Runs one built suite in a fresh worker thread.
     *
     * @param suite - The built suite
     * @param signal - Stops the suite, used by `bail`
     * @returns The suite result
     *
     * @since 2.0.0
     */

    private runLocal(suite: BuiltSuiteInterface, signal: AbortSignal): Promise<SuiteResultInterface> {
        const session = this.session(suite);
        if (suite.error) return Promise.resolve(session.finish([ suite.error ]));

        const workerData = this.options(suite, this.config.getValue(config => config.coverage.enabled));

        return new Promise(done => {
            const worker = new Worker(new URL('./worker.js', import.meta.url), { workerData, stdout: false, stderr: false });
            let settled = false;
            const settle = (errors: Array<ErrorPayloadInterface>): void => {
                if (settled) return;
                settled = true;
                signal.removeEventListener('abort', abort);
                done(session.finish(errors));
            };

            const abort = (): void => {
                worker.terminate();
                settle([]);
            };

            signal.addEventListener('abort', abort, { once: true });
            worker.on('error', (error: Error) => settle([{ name: error.name, message: error.message, stack: error.stack }]));
            worker.on('exit', code => settle(code === 0 ? [] : [{ name: 'Error', message: `The worker exited with code ${ code } before the suite finished.` }]));
            worker.on('message', (event: WorkerEventType) => {
                session.handle(event);
                if (event.kind !== 'done') return;

                settle(event.errors);
                worker.terminate();
            });
        });
    }

    /**
     * Connects a remote runner and routes its messages to the suites that wait for them.
     *
     * @param runner - The runner
     * @returns The error that kept it from connecting, or `undefined`
     *
     * @since 2.0.0
     */

    private async connect(runner: TestRunnerInterface): Promise<ErrorPayloadInterface | undefined> {
        const timeout = runner.connectionTimeout ?? 10_000;
        const onMessage = (data: string | Uint8Array): void => {
            const message = decodeMessage(data);
            if (message) this.pending.get(message.suite)?.(message.event);
        };

        try {
            await within(Promise.resolve(runner.connect(onMessage, runner.id ?? runner.name)), timeout, `The runner "${ runner.name }" did not connect within ${ timeout } ms.`);

            return undefined;
        } catch (error) {
            return { name: 'RunnerError', message: `The runner "${ runner.name }" could not connect: ${ describe(error) }` };
        }
    }

    /**
     * Runs one built suite on a remote runner.
     *
     * @param suite - The built suite
     * @param runner - The runner
     * @param signal - Stops waiting for the suite, used by `bail`
     * @returns The suite result
     *
     * @remarks
     * The script is the remote runtime with the options of the suite, then the bundled spec, then the call that starts it.
     * Stack positions are mapped back through the spec's source map, shifted by the lines of the runtime above it.
     *
     * @since 2.0.0
     */

    private runRemote(suite: BuiltSuiteInterface, runner: TestRunnerInterface, signal: AbortSignal): Promise<SuiteResultInterface> {
        if (suite.error) return Promise.resolve(this.session(suite, runner).finish([ suite.error ]));

        const id = randomUUID();
        this.runtime ??= readFileSync(new URL('./remote.js', import.meta.url), 'utf8');
        // One line of options, then the runtime, so the spec starts after a known number of lines
        const offset = this.runtime.split('\n').length + 1;
        const options = { ...this.options(suite, false), offset };
        const payload = `var __xJetRemote = ${ JSON.stringify({ suite: id, options }) };\n${ this.runtime }\n${ readFileSync(suite.script, 'utf8') }\n;__xJetRemote.run();\n`;
        const session = this.session(suite, runner, offset);
        const timeout = runner.dispatchTimeout ?? -1;

        return new Promise(done => {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const settle = (errors: Array<ErrorPayloadInterface>): void => {
                if (!this.pending.delete(id)) return;
                clearTimeout(timer);
                signal.removeEventListener('abort', abort);
                done(session.finish(errors));
            };

            const abort = (): void => settle([]);
            this.pending.set(id, event => {
                session.handle(event);
                if (event.kind === 'done') settle(event.errors);
            });

            signal.addEventListener('abort', abort, { once: true });
            if (timeout >= 0) {
                timer = setTimeout(() => settle([
                    {
                        name: 'TimeoutError', message: `The runner "${ runner.name }" did not finish the suite within ${ timeout } ms.`
                    }
                ]), timeout);
            }

            Promise.resolve()
                .then(() => runner.dispatch(Buffer.from(payload), id, suite.script))
                .catch((error: unknown) => settle([
                    {
                        name: 'RunnerError', message: `The runner "${ runner.name }" could not run the suite: ${ describe(error) }`
                    }
                ]));
        });
    }
}

/**
 * Waits for a promise, or rejects after a timeout.
 *
 * @param promise - The promise
 * @param ms - The timeout in milliseconds, negative for none
 * @param message - The message of the timeout error
 * @returns The value of the promise
 *
 * @since 2.0.0
 */

function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    if (ms < 0) return promise;
    let timer: ReturnType<typeof setTimeout> | undefined;

    return Promise.race([
        promise,
        new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error(message)), ms);
        })
    ]).finally(() => clearTimeout(timer));
}

/**
 * Describes why a runner failed, in one line.
 *
 * @param error - The error
 * @returns The message, or the codes of an error without one, such as the `AggregateError` of a refused connection
 *
 * @example
 * ```ts
 * describe(new AggregateError([ Object.assign(new Error(''), { code: 'ECONNREFUSED' }) ])); // 'ECONNREFUSED'
 * ```
 *
 * @since 2.0.0
 */

function describe(error: unknown): string {
    const value = <{ message?: string; code?: string; errors?: Array<{ message?: string; code?: string }> }> error;
    if (value?.message) return value.message;
    if (value?.errors?.length) return [ ...new Set(value.errors.map(inner => inner.code ?? inner.message)) ].join(', ');

    return value?.code ?? String(error);
}
