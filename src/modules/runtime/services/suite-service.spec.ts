/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { EventType } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { fnImplementation } from '@runtime/mock/fn.mock';
import { decodeEvent } from '@components/protocol.component';
import { SuiteService } from '@runtime/services/suite.service';
import { EventKind, LogLevel, TestStatus } from '@constants/protocol.constant';

/**
 * Tests
 */

// Runs a spec body against a fresh suite and gives back every event it sent, decoded
const run = async (spec: (api: any) => unknown, options: object = {}): Promise<Array<EventType>> => {
    const events: Array<EventType> = [];
    const suite = new SuiteService({ suite: 3, timeout: 1000, file: 'none', offset: 0, ...options }, bytes => events.push(decodeEvent(bytes)!));
    const snap = (value: unknown): void => suite.snapshots.match(suite.testName(), value);
    await suite.run(() => spec({ ...suite.globals(), snap, log: (message: string) => suite.log(LogLevel.Info, message) }));

    return events;
};

// The end of each node by its name, as status and error messages
const results = (events: Array<EventType>): Record<string, [ TestStatus, Array<string> ]> => {
    const names: Record<number, string> = {};
    const out: Record<string, [ TestStatus, Array<string> ]> = {};
    for (const event of events) {
        if (event.kind === EventKind.Start) names[event.id] = event.name;
        if (event.kind === EventKind.End) out[names[event.id]] = [ event.status, event.errors.map(error => error.message) ];
    }

    return out;
};

describe('SuiteService', () => {
    test('should send start and end for every node in order, then done', async () => {
        const events = await run(({ describe, test }) => describe('math', () => test('adds', () => undefined)));

        expect(events.map(event => event.kind)).toEqual([ EventKind.Start, EventKind.Start, EventKind.End, EventKind.End, EventKind.Done ]);
        expect(events[1]).toMatchObject({ kind: EventKind.Start, suite: 3, id: 2, parent: 1, describe: 0, name: 'adds' });
    });

    test('should report each kind of test with its status', async () => {
        const events = await run(({ test }) => {
            test('passes', () => undefined);
            test('fails', () => {
                throw new Error('boom');
            });
            test.skip('skipped', () => undefined);
            test.todo('later');
            test.failing('known bug', () => {
                throw new Error('x');
            });
            test.failing('fixed bug', () => undefined);
        });

        expect(results(events)).toEqual({
            'passes': [ TestStatus.Passed, []],
            'fails': [ TestStatus.Failed, [ 'boom' ]],
            'skipped': [ TestStatus.Skipped, []],
            'later': [ TestStatus.Todo, []],
            'known bug': [ TestStatus.Passed, []],
            'fixed bug': [ TestStatus.Failed, [ 'The test is marked .failing, but it passed.' ]]
        });
    });

    test('should run only the tests inside .only when one is marked', async () => {
        const events = await run(({ describe, test }) => {
            test('outside', () => undefined);
            describe.only('picked', () => test('inside', () => undefined));
        });

        expect(results(events)).toMatchObject({ outside: [ TestStatus.Skipped, []], inside: [ TestStatus.Passed, []] });
    });

    test('should run each hook around the tests in order', async () => {
        const order: Array<string> = [];
        await run(({ describe, test, beforeAll, afterAll, beforeEach, afterEach }) => {
            beforeEach(() => order.push('outer each'));
            describe('inner', () => {
                beforeAll(() => order.push('all'));
                beforeEach(() => order.push('inner each'));
                afterEach(() => order.push('after each'));
                afterAll(() => order.push('after all'));
                test('a', () => order.push('a'));
                test('b', () => order.push('b'));
            });
        });

        expect(order).toEqual([ 'all', 'outer each', 'inner each', 'a', 'after each', 'outer each', 'inner each', 'b', 'after each', 'after all' ]);
    });

    test('should fail every test of a describe whose beforeAll fails, without running them or repeating the error on the describe', async () => {
        let ran = false;
        const events = await run(({ describe, test, beforeAll }) => describe('group', () => {
            beforeAll(() => {
                throw new Error('setup');
            });
            test('a', () => (ran = true));
        }));

        expect(ran).toBe(false);
        expect(results(events)).toEqual({ group: [ TestStatus.Failed, []], a: [ TestStatus.Failed, [ 'setup' ]] });
    });

    test('should fail a test that runs past its timeout, and one that calls done with an error', async () => {
        const events = await run(({ test }) => {
            test('slow', () => new Promise(() => undefined), 20);
            test('callback', (done: (error?: unknown) => void) => done(new Error('late')));
        });

        expect(results(events)).toEqual({
            slow: [ TestStatus.Failed, [ 'Exceeded the timeout of 20 ms in a test.' ]],
            callback: [ TestStatus.Failed, [ 'late' ]]
        });
    });

    test('should name each case of .each', async () => {
        const events = await run(({ test }) => test.each([ 1, 2 ])('reads %d', () => undefined));

        expect(Object.keys(results(events))).toEqual([ 'reads 1', 'reads 2' ]);
    });

    test('should send a log with the id of the test that wrote it', async () => {
        const events = await run(({ test, log }) => test('talks', () => log('hello')));

        expect(events.find(event => event.kind === EventKind.Log)).toMatchObject({ id: 1, level: LogLevel.Info, message: 'hello' });
    });

    test('should put an error that the spec throws while it loads into done', async () => {
        const events = await run(() => {
            throw new Error('syntax');
        });

        expect(events).toEqual([ expect.objectContaining({ kind: EventKind.Done, errors: [ expect.objectContaining({ message: 'syntax' }) ] }) ]);
    });

    test('should put a suite without tests into done as an error', async () => {
        const [ done ] = await run(() => undefined);

        expect(done).toMatchObject({ kind: EventKind.Done, errors: [{ message: 'The suite does not declare any test.' }] });
    });

    test('should send the stored snapshots that no test checked, and keep those of the failed and skipped tests', async () => {
        const snapshots = { 'kept 1': '1', 'renamed 1': '1', 'fails 1': '1', 'skipped 1': '1' };
        const events = await run(({ test, snap }) => {
            test('kept', () => snap(1));
            test('fails', () => {
                throw new Error('boom');
            });
            test.skip('skipped', () => snap(1));
        }, { snapshots });

        expect(events.find(event => event.kind === EventKind.Snapshot)).toMatchObject({ entries: [], inline: [], obsolete: [ 'renamed 1' ] });
    });

    test('should call no snapshot obsolete when the suite ended with an error', async () => {
        const events = await run(({ test }) => {
            test('a', () => undefined);
            throw new Error('load');
        }, { snapshots: { 'old 1': '1' } });

        expect(events.some(event => event.kind === EventKind.Snapshot)).toBe(false);
    });

    test('should let a test run past its timeout in a debugged run', async () => {
        const events = await run(({ test }) => test('slow', () => new Promise(resolve => setTimeout(resolve, 40)), 10), { debug: true });

        expect(results(events).slow).toEqual([ TestStatus.Passed, []]);
    });

    test('should fail a suite whose describe blocks hold no test', async () => {
        const events = await run(({ describe }: any) => describe('outer', () => describe('inner', () => undefined)));

        expect(events.at(-1)).toMatchObject({ kind: EventKind.Done, errors: [{ message: 'The suite does not declare any test.' }] });
    });

    test('should warn once about the outermost describe block without a test, at its line', async () => {
        const events = await run(({ describe, test }: any) => {
            test('runs', () => undefined);
            describe('outer', () => describe('inner', () => undefined));
        });
        const warnings = events.filter(event => event.kind === EventKind.Log);

        expect(warnings).toEqual([ expect.objectContaining({ id: 0, level: LogLevel.Warn, message: 'The describe "outer" declares no test.', line: expect.any(Number) }) ]);
    });

    test('should reject flags that clash, and a test declared inside a running test', async () => {
        const events = await run(({ test }) => {
            test('nested', () => test('inner', () => undefined));
            expect(() => test.skip.only).toThrow('.only cannot be combined with .skip.');
        });

        expect(results(events).nested).toEqual([ TestStatus.Failed, [ 'A test cannot be declared inside a running test.' ]]);
    });

    test('should run only the tests that the filter or an exact path names', async () => {
        const spec = ({ describe, test }: any): void => describe('parser', () => {
            test('reads', () => undefined);
            test('writes', () => undefined);
        });

        expect(results(await run(spec, { filter: 'reads$' }))).toMatchObject({ reads: [ TestStatus.Passed, []], writes: [ TestStatus.Skipped, []] });
        expect(results(await run(spec, { exact: [[ 'parser', 'writes' ]] }))).toMatchObject({ reads: [ TestStatus.Skipped, []], writes: [ TestStatus.Passed, []] });
    });

    test('should stop the suite after the first failure with bail', async () => {
        const events = await run(({ test }: any) => {
            test('fails', () => {
                throw new Error('x');
            });
            test('never starts', () => undefined);
        }, { bail: true });

        expect(Object.keys(results(events))).toEqual([ 'fails' ]);
    });

    test('should order the tests by the seed, the same on every run', async () => {
        const spec = ({ test }: any): void => [ 'a', 'b', 'c', 'd', 'e' ].forEach(name => test(name, () => undefined));
        const first = Object.keys(results(await run(spec, { seed: 7 })));

        expect(first).not.toEqual([ 'a', 'b', 'c', 'd', 'e' ]);
        expect(Object.keys(results(await run(spec, { seed: 7 })))).toEqual(first);
    });

    test('should clear every mock of the runtime before each test with mocks.clear', async () => {
        const mock = fnImplementation();
        let calls = -1;
        await run(({ test }: any) => {
            test('a', () => mock());
            test('b', () => (calls = mock.mock.calls.length));
        }, { mocks: { clear: true } });

        expect(calls).toBe(0);
    });

    test('should put an error that a timer throws after its test ended into done', async () => {
        // A stand-in process, since a real uncaught error would also reach the xJet that runs this spec
        const real = process;
        const handlers: Record<string, (error: unknown) => void> = {};
        xJet.stubGlobal('process', {
            on: (name: string, handler: (error: unknown) => void) => (handlers[name] = handler),
            off: () => undefined,
            getActiveResourcesInfo: () => real.getActiveResourcesInfo()
        });

        try {
            const events = await run(({ test }: any) => test('leaves a timer', () => void setTimeout(() => {
                handlers.uncaughtException(new Error('thrown after the test ended'));
            }, 20)));

            expect(events.at(-1)).toMatchObject({ kind: EventKind.Done, errors: [{ message: 'thrown after the test ended' }] });
        } finally {
            xJet.unstubAll();
        }
    });

    test('should warn about a timer that the suite leaves running, after waiting up to the timeout', async () => {
        let interval: ReturnType<typeof setInterval> | undefined;
        const events = await run(({ test }: any) => test('leaves an interval', () => void (interval = setInterval(() => undefined, 5))), { timeout: 60 });
        clearInterval(interval);

        expect(events.find(event => event.kind === EventKind.Log)).toMatchObject({
            level: LogLevel.Warn, message: 'The suite left 1 timer running after its last test.'
        });
    });

    test('should send the coverage counters before done when the run collects coverage', async () => {
        const counts = { meta: { statements: [], functions: [], branches: [] }, statements: [ 1 ], functions: [], branches: [] };
        (<any> globalThis).__xJetCoverage = { '/app/a.ts': counts };
        try {
            const events = await run(({ test }) => test('a', () => undefined), { coverage: true });

            expect(events.slice(-2).map(event => event.kind)).toEqual([ EventKind.Coverage, EventKind.Done ]);
            expect(events.at(-2)).toMatchObject({ files: [{ path: '/app/a.ts', statements: [ 1 ] }] });
        } finally {
            delete (<any> globalThis).__xJetCoverage;
        }
    });
});
