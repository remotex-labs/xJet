/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { RuntimeOptionsInterface } from '@runtime/interfaces/suite.interface';
import type { BuiltSpecInterface } from '@services/interfaces/transpiler-service.interface';
import type { ConfigInterface, TestRunnerInterface } from '@interfaces/configuration.interface';
import type { ErrorPayloadInterface, EventType } from '@components/interfaces/protocol-component.interface';
import type { LogLevelType, TestResultInterface, TestStatusType } from '@services/interfaces/runner-service.interface';
import type { RunnerEventType, SuiteResultInterface, SummaryInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { readFileSync } from 'fs';
import { pathToFileURL } from 'url';
import { dirname, relative, resolve } from 'path';
import { Subject } from '@remotex-labs/xobservable';
import { StackProvider } from '@providers/stack.provider';
import { decodeEvent } from '@components/protocol.component';
import { inlineSourceMap } from '@components/source-map.component';
import { EventKind, LogLevel, TestStatus } from '@constants/protocol.constant';
import { runInProcess, runInWorker, scriptFile } from '@services/worker.service';
import { readSnapshots, snapshotFile, writeInlineSnapshots, writeSnapshots } from '@providers/snapshot.provider';

/**
 * The name of each test status, by its value on the wire.
 *
 * @since 2.0.0
 */

const STATUSES: Record<TestStatus, TestStatusType> = {
    [TestStatus.Passed]: 'passed', [TestStatus.Failed]: 'failed', [TestStatus.Skipped]: 'skipped', [TestStatus.Todo]: 'todo'
};

/**
 * The name of each log level, by its value on the wire.
 *
 * @since 2.0.0
 */

const LEVELS: Record<LogLevel, LogLevelType> = {
    [LogLevel.Debug]: 'debug', [LogLevel.Info]: 'info', [LogLevel.Warn]: 'warn', [LogLevel.Error]: 'error'
};

/**
 * How severe each `logLevel` choice is, where a log prints when its own level is at least as severe.
 *
 * @since 2.0.0
 */

const SEVERITY: Record<string, number> = { debug: 0, info: 1, warn: 2, error: 3, silent: 4 };

/**
 * Runs the built specs, locally in worker threads or on the remote runners, and reports every step.
 *
 * @remarks
 * Suites run in lanes, as many at once as `parallel` allows.
 * Without `testRunners`, each suite runs in a worker thread of its own.
 * With them, each suite runs once on every runner, which receives one script:
 * the runtime, the globals of a CommonJS bundle, the bundle, and the call that starts it.
 *
 * Each suite turns its events into a {@link SuiteResultInterface}, with the stacks mapped to the sources
 * and the logs below `logLevel` left out, and every step goes to the subscribers as a {@link RunnerEventType}.
 * With `bail`, the first failed suite stops the rest, and the suites that are running stop at once.
 *
 * @example
 * ```ts
 * const runner = new RunnerService(config);
 * runner.subscribe(event => console.log(event.kind)); // 'start', 'suiteStart', 'testStart', ...
 * const summary = await runner.run(await buildSpecs(specs, config.build));
 * summary.failedSuites; // 0
 * ```
 *
 * @since 2.0.0
 */

export class RunnerService extends Subject<RunnerEventType> {
    /**
     * The handlers of the remote suites that are running, by suite id.
     *
     * @since 2.0.0
     */

    private readonly pending = new Map<number, (event: EventType) => void>();

    /**
     * The last suite id given out, unique across every runner.
     *
     * @since 2.0.0
     */

    private ids = 0;

    /**
     * The runtime script, read on the first remote suite.
     *
     * @since 2.0.0
     */

    private runtime?: string;

    /**
     * How many snapshots the run wrote, rewrote, found obsolete, and removed so far.
     *
     * @since 2.0.0
     */

    private readonly snapshots = { written: 0, updated: 0, obsolete: 0, removed: 0 };

    /**
     * Creates the runner of one run.
     *
     * @param config - The resolved configuration
     *
     * @remarks
     * One instance serves one run, since the suite ids and the subscribers belong to it.
     * Watch mode creates a new one for every rerun.
     *
     * @example
     * ```ts
     * const runner = new RunnerService(config); // nothing runs until run is called
     * ```
     *
     * @since 2.0.0
     */

    constructor(private readonly config: ConfigInterface) {
        super();
    }

    /**
     * Runs every built spec and gives back the totals.
     *
     * @param specs - The built specs
     * @returns The summary of the run
     *
     * @remarks
     * The remote runners connect before the first suite and disconnect after the last,
     * and a runner that does not connect fails each of its suites with the reason.
     * With `randomize` and no seed, a seed is picked here, so the summary can name it and a rerun can repeat it.
     *
     * @example
     * ```ts
     * const { tests, failedSuites } = await runner.run(specs);
     * tests;        // { passed: 12, failed: 0, skipped: 1, todo: 0 }
     * failedSuites; // 0
     * ```
     *
     * @since 2.0.0
     */

    async run(specs: Array<BuiltSpecInterface>): Promise<SummaryInterface> {
        const start = performance.now();
        const runners = this.config.testRunners ?? [];
        const controller = new AbortController();
        const results: Array<SuiteResultInterface> = [];
        const failures = new Map<TestRunnerInterface, ErrorPayloadInterface>();
        const seed = this.config.randomize ? this.config.seed ?? Math.floor(Math.random() * 2 ** 31) : undefined;
        const jobs = runners.length ? runners.flatMap(runner => specs.map(spec => ({ spec, runner }))) : specs.map(spec => ({ spec, runner: undefined }));

        await Promise.all(runners.map(async runner => {
            const error = await this.connect(runner);
            if (error) failures.set(runner, error);
        }));

        this.next({ kind: 'start', sources: jobs.map(job => job.spec.path) });

        let next = 0;
        const lane = async (): Promise<void> => {
            while (next < jobs.length && !controller.signal.aborted) {
                const { spec, runner } = jobs[next++];
                const failure = spec.error ? toPayload(spec.error) : runner && failures.get(runner);
                const result = failure
                    ? this.session(spec, runner).finish([ failure ])
                    : await this.runSuite(spec, runner, seed, controller.signal);

                results.push(result);
                if (result.failed && this.config.bail) controller.abort();
            }
        };

        try {
            await Promise.all(Array.from({ length: Math.min(this.config.parallel, jobs.length) }, lane));
        } finally {
            await Promise.all(runners.map(runner => Promise.resolve().then(() => runner.disconnect?.()).catch(() => undefined)));
        }

        const tests: Record<TestStatusType, number> = { passed: 0, failed: 0, skipped: 0, todo: 0 };
        for (const result of results) for (const test of result.tests) tests[test.status]++;

        return {
            suites: results,
            tests,
            failedSuites: results.filter(result => result.failed).length,
            duration: performance.now() - start,
            seed,
            bailed: controller.signal.aborted,
            snapshots: { ...this.snapshots }
        };
    }

    /**
     * Runs one suite, in a worker or on a remote runner, and gives back its result.
     *
     * @param spec - The built spec
     * @param runner - The remote runner, absent for a local worker
     * @param seed - The seed that orders the tests, absent to keep their order
     * @param signal - Stops the suite when `bail` ends the run
     * @returns The result of the suite
     *
     * @remarks
     * Each call takes the next suite id, so the same spec on two runners gets two ids.
     * The runtime options carry the test settings of the configuration, and `filter` travels as its source text.
     *
     * @since 2.0.0
     */

    private runSuite(spec: BuiltSpecInterface, runner: TestRunnerInterface | undefined, seed: number | undefined, signal: AbortSignal): Promise<SuiteResultInterface> {
        const { timeout, bail, filter, exact, clearMocks, resetMocks, restoreMocks, updateSnapshot, coverage, debug } = this.config;
        const options = {
            suite: ++this.ids,
            timeout,
            bail,
            seed,
            exact,
            filter: filter?.source,
            mocks: { clear: clearMocks, reset: resetMocks, restore: restoreMocks },
            snapshots: readSnapshots(snapshotFile(spec.path)),
            updateSnapshot,
            coverage,
            debug
        };

        return runner ? this.runRemote(spec, runner, options, signal) : this.runLocal(spec, options, signal);
    }

    /**
     * Runs one suite in a worker thread.
     *
     * @param spec - The built spec
     * @param options - The runtime options, without the file and offset
     * @param signal - Stops the worker when `bail` ends the run
     * @returns The result of the suite
     *
     * @remarks
     * The bundle runs as `esm` only when `build` sets that format, and as `cjs` otherwise.
     * A debugged run uses the main process instead of a worker, through {@link runInProcess}.
     * The errors of the `done` event, which the worker sends or {@link runInWorker} makes up after a crash,
     * become the errors of the suite.
     *
     * @since 2.0.0
     */

    private async runLocal(spec: BuiltSpecInterface, options: Omit<RuntimeOptionsInterface, 'file' | 'offset'>, signal: AbortSignal): Promise<SuiteResultInterface> {
        const format = this.config.build.format === 'esm' ? 'esm' : 'cjs';
        const session = this.session(spec, undefined, scriptFile(spec.path, format));
        let errors: Array<ErrorPayloadInterface> = [];

        const onEvent = (event: EventType): void => {
            session.handle(event);
            if (event.kind === EventKind.Done) errors = event.errors;
        };

        if (this.config.debug) await runInProcess(spec, options, format, onEvent);
        else await runInWorker(spec, options, format, onEvent, signal);

        return session.finish(errors);
    }

    /**
     * Connects a remote runner, within its connection timeout.
     *
     * @param runner - The runner
     * @returns The error that fails its suites, or `undefined` when it connected
     *
     * @remarks
     * The timeout is `connectionTimeout`, `10000` by default, and `-1` waits forever, as a debugged run always does.
     * Every message that the runner hands back is decoded and goes to the suite that its id names,
     * and a message that is not an event, or whose suite is not running, is dropped.
     *
     * @since 2.0.0
     */

    private async connect(runner: TestRunnerInterface): Promise<ErrorPayloadInterface | undefined> {
        const timeout = this.config.debug ? -1 : runner.connectionTimeout ?? 10_000;
        const onMessage = (data: string | Uint8Array): void => {
            const event = decodeEvent(data);
            if (event) this.pending.get(event.suite)?.(event);
        };

        try {
            await within(Promise.resolve(runner.connect(onMessage, runner.id ?? runner.name)), timeout, `it did not connect within ${ timeout } ms`);

            return undefined;
        } catch (error) {
            return { name: 'RunnerError', message: `The runner "${ runner.name }" could not connect: ${ (<Error> error)?.message ?? String(error) }`, stack: '' };
        }
    }

    /**
     * Runs one suite on a remote runner.
     *
     * @param spec - The built spec
     * @param runner - The runner
     * @param options - The runtime options, without the file and offset
     * @param signal - Stops waiting for the suite when `bail` ends the run
     * @returns The result of the suite
     *
     * @remarks
     * The script defines the globals that a CommonJS bundle reads, then runs the bundle at the top level,
     * so its functions land on the global, where `xJet.mock` finds them.
     * The lines in front of the bundle are taken off every location and stack frame.
     * A debugged run ends the script with its source map, shifted past those lines, and waits for the suite without a timeout.
     *
     * @since 2.0.0
     */

    private runRemote(
        spec: BuiltSpecInterface, runner: TestRunnerInterface, options: Omit<RuntimeOptionsInterface, 'file' | 'offset'>, signal: AbortSignal
    ): Promise<SuiteResultInterface> {
        this.runtime ??= readFileSync(new URL('runtime.js', import.meta.url), 'utf8');
        const globals = { __filename: spec.path, __dirname: dirname(spec.path), __xJetUrl: pathToFileURL(spec.path).href };
        const names = Object.entries(globals).map(([ key, value ]) => `${ key } = ${ JSON.stringify(value) }`).join(', ');
        const prelude = `${ this.runtime }\nvar module = { exports: {} }, exports = module.exports, ${ names };\n`;
        const offset = prelude.split('\n').length;
        const install = `var __xJetRun = __xJetRuntime.install(${ JSON.stringify({ ...options, file: spec.path, offset }) }, dispatch);`;
        const map = this.config.debug ? inlineSourceMap(spec.map, offset, spec.path) : '';
        const script = `${ prelude }${ install }\n${ spec.code }\n;__xJetRun(function () {});\n${ map }`;
        const session = this.session(spec, runner, spec.path, offset);
        const timeout = this.config.debug ? -1 : runner.dispatchTimeout ?? -1;

        return new Promise(resolve => {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const settle = (errors: Array<ErrorPayloadInterface>): void => {
                if (!this.pending.delete(options.suite)) return;
                clearTimeout(timer);
                signal.removeEventListener('abort', abort);
                resolve(session.finish(errors));
            };

            const abort = (): void => settle([]);
            this.pending.set(options.suite, event => {
                session.handle(event);
                if (event.kind === EventKind.Done) settle(event.errors);
            });

            signal.addEventListener('abort', abort, { once: true });
            if (timeout >= 0) {
                const message = `The runner "${ runner.name }" did not finish the suite within ${ timeout } ms.`;
                timer = setTimeout(() => settle([{ name: 'TimeoutError', message, stack: '' }]), timeout);
            }

            Promise.resolve()
                .then(() => runner.dispatch(Buffer.from(script), options.suite, spec.path))
                .catch((error: unknown) => settle([
                    {
                        name: 'RunnerError', message: `The runner "${ runner.name }" could not run the suite: ${ (<Error> error)?.message ?? String(error) }`, stack: ''
                    }
                ]));
        });
    }

    /**
     * Starts the result of one suite, and returns the handler of its events and the function that ends it.
     *
     * @param spec - The built spec
     * @param runner - The remote runner, absent for a local worker
     * @param file - The filename that the bundle runs under, which its frames name
     * @param offset - The lines in front of the bundle in the script that ran
     * @returns The handler of each event, and `finish`, which adds the errors of `done` and sends `suiteEnd`
     *
     * @remarks
     * A `start` gives each node its name and parent, so the later events, which carry only the id, find their path.
     * The `end` of a `describe` adds the errors of its `afterAll` to the suite.
     *
     * @since 2.0.0
     */

    private session(spec: BuiltSpecInterface, runner?: TestRunnerInterface, file: string = spec.path, offset: number = 0): {
        handle: (event: EventType) => void; finish: (errors: Array<ErrorPayloadInterface>) => SuiteResultInterface;
    } {
        const source = spec.path;
        const name = runner?.name;
        const level = SEVERITY[this.config.logLevel] ?? SEVERITY.info;
        const stack = new StackProvider(spec.map, file, this.config.verbose, offset);
        const nodes = new Map<number, { name: string; parent: number; describe: boolean; line: number; column: number }>();
        const result: SuiteResultInterface = { source, runner: name, tests: [], describes: [], errors: [], logs: [], duration: 0, failed: false };
        const path = (id: number): Array<string> => {
            const names: Array<string> = [];
            for (let node = nodes.get(id); node; node = nodes.get(node.parent)) names.unshift(node.name);

            return names;
        };

        this.next({ kind: 'suiteStart', source, runner: name });

        return {
            handle: (event: EventType): void => {
                if (event.kind === EventKind.Start) {
                    nodes.set(event.id, { name: event.name, parent: event.parent, describe: Boolean(event.describe), line: event.line, column: event.column });
                    const started = { path: path(event.parent), name: event.name, location: stack.position(event.line - offset, event.column) };
                    if (event.describe) this.next({ kind: 'describeStart', source, describe: started, runner: name });
                    else this.next({ kind: 'testStart', source, test: { ...started, ...event.todo ? { status: 'todo' } : event.skip ? { status: 'skipped' } : {} }, runner: name });
                } else if (event.kind === EventKind.End) {
                    const node = nodes.get(event.id);
                    if (node?.describe) {
                        const where = path(event.id).join(' > ');
                        const describe = { path: path(node.parent), name: node.name, duration: event.duration, location: stack.position(node.line - offset, node.column) };
                        result.describes.push(describe);
                        result.errors.push(...event.errors.map(error => stack.resolve({ ...error, message: `In afterAll of "${ where }": ${ error.message }` })));
                        this.next({ kind: 'describeEnd', source, describe, runner: name });
                    } else if (node) {
                        const test: TestResultInterface = {
                            path: path(node.parent),
                            name: node.name,
                            status: STATUSES[event.status],
                            duration: event.duration,
                            errors: event.errors.map(error => stack.resolve(error)),
                            location: stack.position(node.line - offset, node.column)
                        };

                        result.tests.push(test);
                        this.next({ kind: 'testEnd', source, test, runner: name });
                    }
                } else if (event.kind === EventKind.Log) {
                    if (SEVERITY[LEVELS[event.level]] < level) return;
                    const entry = { level: LEVELS[event.level], message: event.message, path: path(event.id), location: stack.position(event.line - offset, event.column) };
                    result.logs.push(entry);
                    this.next({ kind: 'log', source, entry, runner: name });
                } else if (event.kind === EventKind.Coverage) {
                    this.next({ kind: 'coverage', source, files: event.files, runner: name });
                } else if (event.kind === EventKind.Snapshot) {
                    const removed = this.config.updateSnapshot ? event.obsolete : [];
                    const { written, updated } = writeSnapshots(snapshotFile(source), event.entries, removed);
                    const edits = event.inline.flatMap(({ line, column, value }) => {
                        const frame = stack.position(line - offset, column);

                        return frame ? [{ file: frame.file, line: frame.line, column: frame.column, value }] : [];
                    });

                    this.snapshots.written += written.length + writeInlineSnapshots(edits);
                    this.snapshots.updated += updated.length;
                    this.snapshots.obsolete += event.obsolete.length - removed.length;
                    this.snapshots.removed += removed.length;
                } else {
                    result.duration = event.duration;
                }
            },
            finish: (errors: Array<ErrorPayloadInterface>): SuiteResultInterface => {
                result.errors.push(...errors.map(error => stack.resolve(error)));
                result.failed = result.errors.length > 0 || result.tests.some(test => test.status === 'failed');
                this.next({ kind: 'suiteEnd', result });

                return result;
            }
        };
    }
}

/**
 * Turns the build error of a spec into the error of its suite.
 *
 * @param error - The esbuild failure
 * @returns The error, with the place and the notes of each esbuild message, and a stack frame for each place
 *
 * @remarks
 * Each esbuild message with a location starts with its place:
 * the file, relative to the working directory, then its line and its column.
 * Its notes follow on their own lines, such as the place where a duplicate name was declared first.
 * Each place also becomes a frame of the stack, so every reporter shows the code around it and links to it.
 * An error without esbuild messages keeps its own message.
 *
 * @since 2.0.0
 */

function toPayload(error: Error): ErrorPayloadInterface {
    type LocationType = { file: string; line: number; column: number } | null;
    const { errors = [] } = <{ errors?: Array<{ text: string; location?: LocationType; notes?: Array<{ text: string; location?: LocationType }> }> }> error;

    const place = (location?: LocationType): string => location ? `${ relative(process.cwd(), location.file) }:${ location.line }:${ location.column + 1 } ` : '';
    const lines = errors.flatMap(({ text, location, notes = [] }) => [ `${ place(location) }${ text }`, ...notes.map(note => `  ${ place(note.location) }${ note.text }`) ]);
    const frames = errors.flatMap(({ location }) => location ? [ `    at ${ resolve(process.cwd(), location.file) }:${ location.line }:${ location.column + 1 }` ] : []);

    return { name: 'BuildError', message: lines.join('\n') || error.message, stack: frames.length ? [ 'BuildError', ...frames ].join('\n') : '' };
}

/**
 * Rejects when a promise does not settle within a time.
 *
 * @typeParam T - The value of the promise
 * @param promise - The promise
 * @param ms - The time, in milliseconds, where a negative number waits forever
 * @param message - The message of the error on timeout
 * @returns The promise, raced against the timer
 *
 * @remarks
 * The timer is cleared once the race settles, so it never keeps the process alive.
 *
 * @since 2.0.0
 */

async function within<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    if (ms < 0) return promise;
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
        return await Promise.race([ promise, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(message)), ms))) ]);
    } finally {
        clearTimeout(timer);
    }
}
