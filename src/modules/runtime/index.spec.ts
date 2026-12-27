/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { EventType } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { install } from '@runtime/index';
import { decodeEvent } from '@components/protocol.component';
import { EventKind, LogLevel, TestStatus } from '@constants/protocol.constant';

/**
 * Tests
 */

// Installs a runtime onto a plain object, so the globals of the running spec stay untouched
const setup = (): { target: Record<string, any>; events: Array<EventType>; run: (collect: () => unknown) => Promise<void> } => {
    const target: Record<string, any> = {};
    const events: Array<EventType> = [];
    const run = install({ suite: 5, timeout: 1000, file: 'none', offset: 0 }, bytes => events.push(decodeEvent(bytes)!), target);

    return { target, events, run };
};

describe('install', () => {
    test('should put the globals of a spec on the target', () => {
        const { target } = setup();

        const names = [ '__xJetModule', 'afterAll', 'afterEach', 'beforeAll', 'beforeEach', 'console', 'describe', 'expect', 'fail', 'it', 'test', 'xJet' ];

        expect(Object.getOwnPropertyNames(target).sort()).toEqual(names);
        expect(Object.keys(target.xJet)).toEqual(expect.arrayContaining([ 'fn', 'mock', 'spyOn', 'useFakeTimers', 'stubEnv', 'restoreAllMocks', 'log' ]));
    });

    test('should send each console call as a log of its level, formatted', () => {
        const { target, events } = setup();
        target.console.log('a %s', 'b');
        target.console.warn({ c: 1 });

        expect(events.map(event => event.kind === EventKind.Log && [ event.level, event.message ])).toEqual([[ LogLevel.Info, 'a b' ], [ LogLevel.Warn, 'Object { c: 1 }' ]]);
    });

    test('should run the tests that the spec declares on the target, then send done', async () => {
        const { target, events, run } = setup();
        await run(() => target.test('adds', () => target.expect(1 + 1).toBe(2)));

        expect(events.map(event => event.kind)).toEqual([ EventKind.Start, EventKind.End, EventKind.Done ]);
        expect(events[1]).toMatchObject({ suite: 5, status: TestStatus.Passed });
    });

    test('should mock a module by its id, which __xJetModule then reads', () => {
        const { target } = setup();
        target.xJet.mock('./config-id-of-the-install-spec', (actual: Record<string, unknown>) => ({ ...actual, port: 1 }));

        expect({ ...target.__xJetModule('./config-id-of-the-install-spec', { port: 80, host: 'a' }) }).toEqual({ port: 1, host: 'a' });
    });

    test('should fail with a FailError from fail', () => {
        const { target } = setup();

        expect(() => target.fail('stop')).toThrow('stop');
        expect(() => target.fail()).toThrow('fail() was called.');
    });

    test('should throw an error given to fail as it is, and format any other value', () => {
        const { target } = setup();
        const error = new TypeError('no config');
        const thrown = (value: unknown): unknown => {
            try {
                target.fail(value);
            } catch (caught) {
                return caught;
            }
        };

        expect(thrown(error)).toBe(error);
        expect(thrown({ status: 500 })).toMatchObject({ name: 'FailError', message: expect.stringContaining('status: 500') });
    });
});
