/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { EventType } from '@components/interfaces/protocol-component.interface';
import type { BuiltSpecInterface } from '@services/interfaces/transpiler-service.interface';

/**
 * Imports
 */

import { readFileSync } from 'fs';
import { RunnerService } from '@services/runner.service';
import { writeSnapshots } from '@providers/snapshot.provider';
import { runInProcess, runInWorker } from '@services/worker.service';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { encodeError, encodeEvent } from '@components/protocol.component';
import { EventKind, LogLevel, TestStatus } from '@constants/protocol.constant';

/**
 * Tests
 */

// The real readFileSync, kept before a test swaps the binding to serve the runtime script
const read = readFileSync;

const error = { name: 'Error', message: 'boom', stack: '' };

// A built spec, which has a build error when one is given
const spec = (path: string, buildError?: object): BuiltSpecInterface => <any> ({ path, code: 'spec code', map: '', inputs: [ path ], error: buildError });

// The configuration of a run, one suite at a time unless the test says otherwise
const config = (options: object = {}): any => ({ ...DefaultConfiguration, parallel: 1, verbose: false, build: {}, ...options });

// The events of one suite: a describe with a passing and a failing test, a log, and the end
const suiteEvents = (suite: number): Array<EventType> => [
    { kind: EventKind.Start, suite, id: 1, parent: 0, describe: 1, skip: 0, only: 0, todo: 0, failing: 0, line: 0, column: 0, name: 'group' },
    { kind: EventKind.Start, suite, id: 2, parent: 1, describe: 0, skip: 0, only: 0, todo: 0, failing: 0, line: 0, column: 0, name: 'adds' },
    { kind: EventKind.Log, suite, id: 2, level: LogLevel.Info, line: 0, column: 0, message: 'hello' },
    { kind: EventKind.End, suite, id: 2, status: TestStatus.Passed, duration: 1, errors: [] },
    { kind: EventKind.Start, suite, id: 3, parent: 1, describe: 0, skip: 0, only: 0, todo: 0, failing: 0, line: 0, column: 0, name: 'fails' },
    { kind: EventKind.End, suite, id: 3, status: TestStatus.Failed, duration: 1, errors: [ error ] },
    { kind: EventKind.End, suite, id: 1, status: TestStatus.Passed, duration: 2, errors: [] },
    { kind: EventKind.Done, suite, duration: 3, errors: [] }
];

describe('RunnerService', () => {
    let worker: any;

    beforeEach(() => {
        xJet.restoreAllMocks();

        worker = xJet.mock(runInWorker).mockImplementation(<any> (async (_: unknown, options: { suite: number }, __: unknown, onEvent: (event: EventType) => void) => {
            for (const event of suiteEvents(options.suite)) onEvent(event);
        }));
    });

    describe('run', () => {
        test('should turn the events of each suite into its results and the totals', async () => {
            const summary = await new RunnerService(config()).run([ spec('/app/a.spec.ts') ]);

            expect(summary).toMatchObject({ tests: { passed: 1, failed: 1, skipped: 0, todo: 0 }, failedSuites: 1, bailed: false, seed: undefined });
            expect(summary.suites[0].tests.map(({ path, name, status }) => ({ path, name, status }))).toEqual([
                { path: [ 'group' ], name: 'adds', status: 'passed' },
                { path: [ 'group' ], name: 'fails', status: 'failed' }
            ]);
            expect(summary.suites[0].logs).toEqual([ expect.objectContaining({ level: 'info', message: 'hello', path: [ 'group', 'adds' ] }) ]);
            expect(summary.suites[0].describes).toEqual([ expect.objectContaining({ path: [], name: 'group', duration: expect.any(Number) }) ]);
        });

        test('should count the obsolete snapshots, and remove them with updateSnapshot', async () => {
            const write = xJet.mock(writeSnapshots).mockReturnValue({ written: [], updated: [] });
            worker.mockImplementation(<any> (async (_: unknown, options: { suite: number }, __: unknown, onEvent: (event: EventType) => void) => {
                onEvent({ kind: EventKind.Snapshot, suite: options.suite, entries: [], inline: [], obsolete: [ 'old 1', 'old 2' ] });
                onEvent({ kind: EventKind.Done, suite: options.suite, duration: 1, errors: [] });
            }));

            const kept = await new RunnerService(config()).run([ spec('/app/a.spec.ts') ]);
            const removed = await new RunnerService(config({ updateSnapshot: true })).run([ spec('/app/a.spec.ts') ]);

            expect([ kept.snapshots, removed.snapshots ]).toEqual([
                { written: 0, updated: 0, obsolete: 2, removed: 0 },
                { written: 0, updated: 0, obsolete: 0, removed: 2 }
            ]);
            expect(write.mock.calls.map(call => call[2])).toEqual([[], [ 'old 1', 'old 2' ]]);
        });

        test('should run a debugged suite in this process instead of a worker', async () => {
            const inProcess = xJet.mock(runInProcess).mockImplementation(<any> worker.getMockImplementation());
            const summary = await new RunnerService(config({ debug: true })).run([ spec('/app/a.spec.ts') ]);

            expect(worker).not.toHaveBeenCalled();
            expect(inProcess.mock.calls[0][1]).toMatchObject({ debug: true });
            expect(summary.tests).toMatchObject({ passed: 1, failed: 1 });
        });

        test('should tell every step to its subscribers, in order', async () => {
            const runner = new RunnerService(config());
            const kinds: Array<string> = [];
            runner.subscribe(event => kinds.push(event.kind));
            await runner.run([ spec('/app/a.spec.ts') ]);

            expect(kinds).toEqual([ 'start', 'suiteStart', 'describeStart', 'testStart', 'log', 'testEnd', 'testStart', 'testEnd', 'describeEnd', 'suiteEnd' ]);
        });

        test('should leave out the logs below the log level', async () => {
            const summary = await new RunnerService(config({ logLevel: 'warn' })).run([ spec('/app/a.spec.ts') ]);

            expect(summary.suites[0].logs).toEqual([]);
        });

        test('should hand the run options to the runtime of each suite', async () => {
            const runner = new RunnerService(config({ filter: /^parser/, exact: [[ 'a' ]], bail: true, clearMocks: true, randomize: true, seed: 9 }));
            await runner.run([ spec('/app/a.spec.ts') ]);

            expect(worker.mock.calls[0][1]).toEqual({
                suite: 1,
                timeout: 5000,
                bail: true,
                seed: 9,
                exact: [[ 'a' ]],
                filter: '^parser',
                mocks: { clear: true, reset: false, restore: false },
                snapshots: {},
                updateSnapshot: undefined,
                coverage: false
            });
        });

        test('should pick a seed when randomize is on without one, and report it', async () => {
            const { seed } = await new RunnerService(config({ randomize: true })).run([ spec('/app/a.spec.ts') ]);

            expect(worker.mock.calls[0][1].seed).toBe(seed);
            expect(Number.isInteger(seed)).toBe(true);
        });

        test('should fail a spec that did not build without running it, naming where it failed', async () => {
            const buildError = { message: 'Build failed', errors: [{ text: 'Unexpected ";"', location: { file: `${ process.cwd() }/a.spec.ts`, line: 3, column: 7 } }] };
            const summary = await new RunnerService(config()).run([ spec('/app/a.spec.ts', buildError) ]);

            expect(worker).not.toHaveBeenCalled();
            expect(summary.suites[0]).toMatchObject({ failed: true, errors: [{ name: 'BuildError', message: 'a.spec.ts:3:8 Unexpected ";"' }] });
        });

        test('should add the notes of a build error, and a frame for its place, so reporters show the code around it', async () => {
            const location = { file: `${ process.cwd() }/a.spec.ts`, line: 3, column: 7 };
            const note = { text: 'The first declaration is here', location: { ...location, line: 1 } };
            const buildError = { message: 'Build failed', errors: [{ text: 'Duplicate "a"', location, notes: [ note ] }] };
            const summary = await new RunnerService(config()).run([ spec(location.file, buildError) ]);

            expect(summary.suites[0].errors[0]).toMatchObject({
                message: 'a.spec.ts:3:8 Duplicate "a"\n  a.spec.ts:1:8 The first declaration is here',
                frames: [{ file: location.file, line: 3, column: 8 }]
            });
        });

        test('should put the errors of an afterAll, and those of done, on the suite', async () => {
            worker.mockImplementation(<any> (async (_: unknown, options: { suite: number }, __: unknown, onEvent: (event: EventType) => void) => {
                const [ group, adds,, passed ] = suiteEvents(options.suite);
                onEvent(group);
                onEvent(adds);
                onEvent(passed);
                onEvent({ kind: EventKind.End, suite: options.suite, id: 1, status: TestStatus.Failed, duration: 1, errors: [ error ] });
                onEvent({ kind: EventKind.Done, suite: options.suite, duration: 1, errors: [{ ...error, message: 'crashed' }] });
            }));

            const { suites: [ suite ] } = await new RunnerService(config()).run([ spec('/app/a.spec.ts') ]);

            expect(suite.errors.map(({ message }) => message)).toEqual([ 'In afterAll of "group": boom', 'crashed' ]);
            expect(suite.failed).toBe(true);
        });

        test('should start nothing more after the first failed suite with bail', async () => {
            const summary = await new RunnerService(config({ bail: true })).run([ spec('/app/a.spec.ts'), spec('/app/b.spec.ts') ]);

            expect(worker).toHaveBeenCalledTimes(1);
            expect(summary).toMatchObject({ bailed: true, failedSuites: 1 });
        });

        test('should run as many suites at once as parallel allows', async () => {
            let running = 0;
            let most = 0;
            worker.mockImplementation(<any> (async (_: unknown, options: { suite: number }, __: unknown, onEvent: (event: EventType) => void) => {
                most = Math.max(most, ++running);
                await new Promise(resolve => setTimeout(resolve, 5));
                running--;
                onEvent({ kind: EventKind.Done, suite: options.suite, duration: 1, errors: [] });
            }));

            await new RunnerService(config({ parallel: 2 })).run([ spec('/a.spec.ts'), spec('/b.spec.ts'), spec('/c.spec.ts') ]);

            expect(most).toBe(2);
        });
    });

    describe('the remote runners', () => {
        beforeEach(() => {
            xJet.mock(readFileSync).mockImplementation(<any> ((path: unknown, ...rest: Array<unknown>) =>
                String(path).endsWith('runtime.js') ? 'RUNTIME' : Reflect.apply(read, undefined, [ path, ...rest ])));
        });

        // A runner that answers each dispatch with the events of the suite, after it saw the script
        const runner = (name: string, scripts: Array<string> = []): any => {
            let send: (data: Uint8Array) => void = () => undefined;

            return {
                name,
                connect: (onMessage: typeof send): void => void (send = onMessage),
                dispatch: (script: Buffer, suite: number): void => {
                    scripts.push(script.toString());
                    setTimeout(() => suiteEvents(suite).forEach(event => send(encodeEvent(event))), 1);
                },
                disconnect: xJet.fn()
            };
        };

        test('should end the script of a debugged suite with its source map and its name, and wait for it without a timeout', async () => {
            const scripts: Array<string> = [];
            const built = { ...spec('/app/a.spec.ts'), map: JSON.stringify({ version: 3, sources: [ 'a.ts' ], mappings: 'AAAA' }) };
            const summary = await new RunnerService(config({ debug: true, testRunners: [{ ...runner('alpha', scripts), dispatchTimeout: 0 }] })).run([ built ]);

            expect(summary.tests.passed).toBe(1);
            expect(scripts[0]).toMatch(/\n\/\/# sourceMappingURL=data:application\/json;charset=utf-8;base64,\S+\n\/\/# sourceURL=\/app\/a\.spec\.ts\n$/);
        });

        test('should run each spec once on every runner, count it once for each, and name the runner on each result', async () => {
            const scripts: Array<string> = [];
            const runners = [ runner('alpha', scripts), runner('beta') ];
            const service = new RunnerService(config({ testRunners: runners }));
            const started: Array<Array<string>> = [];
            service.subscribe(event => event.kind === 'start' && started.push(event.sources));
            const summary = await service.run([ spec('/app/a.spec.ts') ]);

            expect(worker).not.toHaveBeenCalled();
            expect(summary.suites.map(suite => suite.runner).sort()).toEqual([ 'alpha', 'beta' ]);
            expect(summary.tests.passed).toBe(2);
            expect(started).toEqual([[ '/app/a.spec.ts', '/app/a.spec.ts' ]]);
            expect(runners[0].disconnect).toHaveBeenCalled();
            expect(scripts[0]).toMatch(/^RUNTIME\nvar module = \{ exports: \{\} \}, exports = module.exports, __filename = "\/app\/a.spec.ts"/);
            expect(scripts[0]).toContain('"offset":3');
            expect(scripts[0]).toMatch(/\nspec code\n;__xJetRun\(function \(\) \{\}\);\n$/);
        });

        test('should fail every suite of a runner that does not connect', async () => {
            const down = {
                ...runner('down'),
                connect: (): never => {
                    throw new Error('ECONNREFUSED');
                } 
            };

            const summary = await new RunnerService(config({ testRunners: [ down ] })).run([ spec('/app/a.spec.ts') ]);

            expect(summary.suites[0].errors[0].message).toBe('The runner "down" could not connect: ECONNREFUSED');
        });

        test('should fail a suite that the runner does not finish within its dispatch timeout', async () => {
            const silent = { ...runner('silent'), dispatchTimeout: 20, dispatch: (): void => undefined };
            const summary = await new RunnerService(config({ testRunners: [ silent ] })).run([ spec('/app/a.spec.ts') ]);

            expect(summary.suites[0].errors[0]).toMatchObject({ name: 'TimeoutError', message: 'The runner "silent" did not finish the suite within 20 ms.' });
        });

        test('should fail a suite that the runner ends with encodeError', async () => {
            let send: (data: Uint8Array) => void = () => undefined;
            const failing = {
                name: 'sandbox',
                connect: (onMessage: typeof send): void => void (send = onMessage),
                dispatch: (_: Buffer, suite: number): void => void setTimeout(() => send(encodeError(new Error('could not load'), suite)), 1)
            };

            const summary = await new RunnerService(config({ testRunners: [ failing ] })).run([ spec('/app/a.spec.ts') ]);

            expect(summary.suites[0]).toMatchObject({ failed: true, errors: [{ message: 'could not load' }] });
        });
    });
});
