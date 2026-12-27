/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { expect } from '@remotex-labs/xjet-expect';
import type { mockModule } from '@runtime/mock/module.mock';
import type { spyOnImplementation } from '@runtime/mock/spy.mock';
import type { stripAnsi } from '@runtime/components/ansi.component';
import type { stubEnv, stubGlobal, unstubAll } from '@runtime/mock/stub.mock';
import type { fnImplementation, mockImplementation } from '@runtime/mock/fn.mock';
import type { advanceTimersByTime, advanceTimersByTimeAsync, clearAllTimers } from '@runtime/services/timer.service';
import type { flushPromises, runAllTimers, runAllTimersAsync, runOnlyPendingTimers } from '@runtime/services/timer.service';
import type { runOnlyPendingTimersAsync, sleep, useFakeTimers, useRealTimers, waitFor } from '@runtime/services/timer.service';

/**
 * The callback that a test or hook body receives when it declares one parameter more than its arguments.
 *
 * @remarks
 * The body ends when it calls the callback, not when it returns.
 * Calling it with a truthy error fails the test or hook, and the timeout still applies.
 *
 * @example
 * ```ts
 * test('reads the file', done => {
 *     readFile('a.txt', error => done(error));
 * });
 * ```
 *
 * @since 2.0.0
 */

export type DoneCallbackType = (error?: unknown) => void;

/**
 * A test or hook body that is synchronous, returns a promise, or takes a {@link DoneCallbackType}.
 *
 * @remarks
 * A thrown error or a rejected promise fails the test or hook.
 *
 * @example
 * ```ts
 * beforeEach(async () => {
 *     await db.connect();
 * });
 * ```
 *
 * @see DoneCallbackType
 * @since 2.0.0
 */

export type CallbackHandlerType = ((done: DoneCallbackType) => void) | (() => unknown);

/**
 * The function that `test.each` returns, which declares one test for each case.
 *
 * @typeParam T - The arguments of one case
 *
 * @remarks
 * Each test receives the arguments of its case, followed by a {@link DoneCallbackType} for a body that wants one.
 * The name goes through the `printf` placeholders with the arguments of the case.
 *
 * @example
 * ```ts
 * test.each([ [ 1, 2 ] ])('adds %d and %d', (a, b) => expect(a + b).toBe(3)); // declares 'adds 1 and 2'
 * ```
 *
 * @since 2.0.0
 */

export type TestCallbackType<T extends Array<unknown>> = (
    name: string, fn: (...args: [ ...T, DoneCallbackType ]) => unknown, timeout?: number
) => void;

/**
 * The function that `describe.each` returns, which declares one `describe` for each case.
 *
 * @typeParam T - The arguments of one case
 *
 * @remarks
 * Each body receives the arguments of its case and must be synchronous, like any other `describe` body.
 *
 * @example
 * ```ts
 * describe.each([ 'en', 'fr' ])('in %s', locale => {
 *     test('formats a date', () => expect(format(date, locale)).toBeTruthy());
 * });
 * ```
 *
 * @since 2.0.0
 */

export type DescribeCallbackType<T extends Array<unknown>> = (name: string, fn: (...args: T) => void) => void;

/**
 * The `.each` overloads that `test` and `describe` share.
 *
 * @typeParam R - Whether a case list declares tests or `describe` blocks
 *
 * @remarks
 * The name of every case goes through the `printf` placeholders, such as `%s`, `%d`, and `%#` for the index,
 * and `$name` reads a key of the first argument, as the rows of a tagged template table give it.
 *
 * @example
 * ```ts
 * test.each([ [ 1, 1, 2 ], [ 2, 3, 5 ] ])('%d + %d = %d', (a, b, sum) => expect(a + b).toBe(sum));
 * test.each({ a: 1 }, { a: 2 })('a = $a', ({ a }) => expect(a).toBeGreaterThan(0));
 * test.each`
 *     a    | b
 *     ${1} | ${2}
 * `('$a < $b', ({ a, b }) => expect(a).toBeLessThan(b));
 * ```
 *
 * @since 2.0.0
 */

export interface EachInterface<R extends 'test' | 'describe'> {
    /**
     * Takes the cases from a tagged template table, each row given as one object keyed by the column headings.
     *
     * @remarks
     * The first line holds the headings, separated by `|`, and the values fill the rows from left to right.
     * An empty heading, or values that do not fill the last row, throw.
     *
     * @example
     * ```ts
     * test.each`
     *     a    | b
     *     ${1} | ${2}
     * `('$a < $b', ({ a, b }) => expect(a).toBeLessThan(b)); // declares '1 < 2'
     * ```
     *
     * @since 2.0.0
     */

    <T extends Array<unknown>>(table: TemplateStringsArray, ...values: T): EachResultType<R, [ Record<string, T[number]> ]>;

    /**
     * Takes the cases from one array, where a row that is an array spreads into the arguments.
     *
     * @remarks
     * Any row that is not an array becomes the only argument of its case.
     *
     * @example
     * ```ts
     * test.each([ [ 1, 2 ], [ 3, 4 ] ])('adds %d and %d', (a, b) => {}); // declares two tests
     * ```
     *
     * @since 2.0.0
     */

    <T>(table: ReadonlyArray<T>): EachResultType<R, T extends ReadonlyArray<unknown> ? [ ...T ] : [ T ]>;

    /**
     * Takes the cases one for each argument, each passed whole as the only argument.
     *
     * @remarks
     * An array given this way still spreads into the arguments of its case.
     *
     * @example
     * ```ts
     * test.each({ a: 1 }, { a: 2 })('a = $a', ({ a }) => expect(a).toBeGreaterThan(0)); // declares 'a = 1' and 'a = 2'
     * ```
     *
     * @since 2.0.0
     */

    <T>(...cases: Array<T>): EachResultType<R, [ T ]>;
}

/**
 * Picks the callback type that `.each` returns for `test` or `describe`.
 *
 * @typeParam R - Whether the cases declare tests or `describe` blocks
 * @typeParam T - The arguments of one case
 *
 * @example
 * ```ts
 * type Tests = EachResultType<'test', [ number ]>; // TestCallbackType<[ number ]>
 * ```
 *
 * @since 2.0.0
 */

export type EachResultType<R extends 'test' | 'describe', T extends Array<unknown>> =
    R extends 'test' ? TestCallbackType<T> : DescribeCallbackType<T>;

/**
 * The `test` and `it` globals.
 *
 * @remarks
 * A test without a body is a todo.
 * Modifiers chain, such as `test.only.each(...)`, and conflicting ones, such as `.skip.only`, throw.
 * A test declared inside a running test throws.
 *
 * @example
 * ```ts
 * test('adds', () => expect(1 + 1).toBe(2));
 * test.skip('waits for the fix', () => {});
 * test.todo('handles an empty list');
 * ```
 *
 * @since 1.0.0
 */

export interface TestDirectiveInterface {
    /**
     * Declares a test.
     *
     * @param name - The test name
     * @param fn - The body, omitted for a todo
     * @param timeout - The timeout in milliseconds, the configured default when omitted
     *
     * @example
     * ```ts
     * test('loads the user', async () => {
     *     expect(await load(1)).toEqual({ id: 1 });
     * }, 10_000);
     * ```
     *
     * @since 1.0.0
     */

    (name: string, fn?: CallbackHandlerType, timeout?: number): void;

    /**
     * Declares one test for each case.
     *
     * @example
     * ```ts
     * test.each([ 1, 2 ])('accepts %d', n => expect(n).toBeGreaterThan(0)); // 'accepts 1' and 'accepts 2'
     * ```
     *
     * @see EachInterface
     * @since 2.0.0
     */

    each: EachInterface<'test'>;

    /**
     * Declares tests that the report shows as skipped and never runs.
     *
     * @example
     * ```ts
     * test.skip('waits for the fix', () => {}); // reported as skipped
     * ```
     *
     * @since 1.0.0
     */

    readonly skip: TestDirectiveInterface;

    /**
     * Declares tests that run alone.
     *
     * @remarks
     * When any test or `describe` of the suite is `.only`, every test outside such a node is skipped.
     *
     * @example
     * ```ts
     * test.only('runs alone', () => {});
     * test('is skipped', () => {});
     * ```
     *
     * @since 1.0.0
     */

    readonly only: TestDirectiveInterface;

    /**
     * Declares tests that the report shows as todo.
     *
     * @remarks
     * A body, when given, never runs.
     *
     * @example
     * ```ts
     * test.todo('handles an empty list'); // reported as todo
     * ```
     *
     * @since 1.0.0
     */

    readonly todo: TestDirectiveInterface;

    /**
     * Declares tests that are expected to fail, so a failure passes and a pass fails.
     *
     * @example
     * ```ts
     * test.failing('rejects a bad input', () => expect(parse('x')).toBe(1)); // passes while parse still throws
     * ```
     *
     * @since 1.0.0
     */

    readonly failing: TestDirectiveInterface;
}

/**
 * The `describe` global.
 *
 * @remarks
 * A `describe` body must be synchronous, and it runs once while the spec loads to declare the tests inside.
 * A body that returns a promise throws.
 *
 * @example
 * ```ts
 * describe('Calculator', () => {
 *     test('adds', () => expect(add(1, 2)).toBe(3));
 * });
 * ```
 *
 * @since 1.0.0
 */

export interface DescribeDirectiveInterface {
    /**
     * Declares a group of tests.
     *
     * @param name - The group name
     * @param fn - The body that declares the tests and hooks of the group
     *
     * @example
     * ```ts
     * describe('login', () => {
     *     beforeEach(() => reset());
     *     test('accepts a valid password', () => expect(login('a', 'b')).toBe(true));
     * });
     * ```
     *
     * @since 1.0.0
     */

    (name: string, fn: () => void): void;

    /**
     * Declares one `describe` for each case.
     *
     * @example
     * ```ts
     * describe.each([ 'en', 'fr' ])('in %s', locale => {
     *     test('formats', () => expect(format(1, locale)).toBeTruthy());
     * });
     * ```
     *
     * @see EachInterface
     * @since 2.0.0
     */

    each: EachInterface<'describe'>;

    /**
     * Declares a group whose tests are all skipped.
     *
     * @example
     * ```ts
     * describe.skip('under development', () => {
     *     test('new feature', () => {}); // reported as skipped
     * });
     * ```
     *
     * @since 1.0.0
     */

    readonly skip: DescribeDirectiveInterface;

    /**
     * Declares a group whose tests run alone.
     *
     * @example
     * ```ts
     * describe.only('critical path', () => {
     *     test('runs', () => {});
     * });
     * ```
     *
     * @since 1.0.0
     */

    readonly only: DescribeDirectiveInterface;
}

/**
 * A hook global, which is `beforeAll`, `afterAll`, `beforeEach`, or `afterEach`.
 *
 * @param fn - The hook body
 * @param timeout - The timeout in milliseconds, the configured default when omitted
 *
 * @remarks
 * A hook belongs to the `describe` that declares it, or to the whole spec outside any `describe`.
 * A failing `beforeAll` fails every test below it without running them.
 *
 * @example
 * ```ts
 * beforeEach(() => xJet.useFakeTimers());
 * afterEach(() => xJet.useRealTimers());
 * ```
 *
 * @since 2.0.0
 */

export type HookDirectiveType = (fn: CallbackHandlerType, timeout?: number) => void;

/**
 * The `xJet` global of a spec, with its mocks, stubs, fake timers, and log methods.
 *
 * @remarks
 * Every member is the runtime function that the global holds.
 *
 * @example
 * ```ts
 * const read = xJet.mock(readFileSync).mockReturnValue('text');
 * xJet.advanceTimersByTime(1000);
 * ```
 *
 * @since 2.0.0
 */

export interface XJetInterface {
    /**
     * Creates a standalone mock function.
     *
     * @example
     * ```ts
     * const onSave = xJet.fn();
     * onSave('a');
     * onSave.mock.calls; // [ [ 'a' ] ]
     * ```
     *
     * @since 1.0.0
     */

    readonly fn: typeof fnImplementation;

    /**
     * Replaces a function, class, or value with a mock, which every caller in the bundle then gets.
     *
     * @remarks
     * Given a module id and a factory instead, as `xJet.mock('./config', actual => ({ ...actual, port: 1 }))`,
     * it replaces the whole module for every import of it in the suite.
     *
     * @example
     * ```ts
     * xJet.mock(readFileSync).mockReturnValue('text');
     * readFileSync('a.txt'); // 'text'
     * ```
     *
     * @since 1.0.0
     */

    readonly mock: typeof mockImplementation & typeof mockModule;

    /**
     * Replaces a method, getter, or property of an object with a mock that calls the original.
     *
     * @example
     * ```ts
     * const spy = xJet.spyOn(user, 'getName');
     * user.getName(); // the original result
     * spy.mock.calls; // [ [] ]
     * ```
     *
     * @since 1.0.0
     */

    readonly spyOn: typeof spyOnImplementation;

    /**
     * Clears the recorded calls of every mock.
     *
     * @example
     * ```ts
     * xJet.clearAllMocks();
     * mockFn.mock.calls; // []
     * ```
     *
     * @since 1.0.0
     */

    readonly clearAllMocks: () => void;

    /**
     * Clears every mock and drops its implementation.
     *
     * @example
     * ```ts
     * xJet.resetAllMocks();
     * mockFn(); // undefined
     * ```
     *
     * @since 1.0.0
     */

    readonly resetAllMocks: () => void;

    /**
     * Puts the original back in place of every mock and spy.
     *
     * @example
     * ```ts
     * afterEach(() => xJet.restoreAllMocks());
     * ```
     *
     * @since 1.0.0
     */

    readonly restoreAllMocks: () => void;

    /**
     * Sets an environment variable until `unstubAll`.
     *
     * @example
     * ```ts
     * xJet.stubEnv('CI', 'true');
     * process.env.CI; // 'true'
     * ```
     *
     * @since 2.0.0
     */

    readonly stubEnv: typeof stubEnv;

    /**
     * Sets a global until `unstubAll`.
     *
     * @example
     * ```ts
     * xJet.stubGlobal('NO_COLOR', true); // true
     * ```
     *
     * @since 2.0.0
     */

    readonly stubGlobal: typeof stubGlobal;

    /**
     * Restores every stubbed global and environment variable.
     *
     * @example
     * ```ts
     * afterEach(() => xJet.unstubAll());
     * ```
     *
     * @since 2.0.0
     */

    readonly unstubAll: typeof unstubAll;

    /**
     * Writes a log entry at the info level.
     *
     * @example
     * ```ts
     * xJet.log('value is', 42); // a log event with 'value is 42'
     * ```
     *
     * @since 1.0.0
     */

    readonly log: typeof console.log;

    /**
     * Writes a log entry at the info level.
     *
     * @example
     * ```ts
     * xJet.info('loaded'); // a log event at the info level
     * ```
     *
     * @since 1.0.0
     */

    readonly info: typeof console.info;

    /**
     * Writes a log entry at the warn level.
     *
     * @example
     * ```ts
     * xJet.warn('slow query'); // a log event at the warn level
     * ```
     *
     * @since 1.0.0
     */

    readonly warn: typeof console.warn;

    /**
     * Writes a log entry at the error level.
     *
     * @example
     * ```ts
     * xJet.error('failed'); // a log event at the error level
     * ```
     *
     * @since 1.0.0
     */

    readonly error: typeof console.error;

    /**
     * Writes a log entry at the debug level.
     *
     * @example
     * ```ts
     * xJet.debug('state', state); // a log event at the debug level
     * ```
     *
     * @since 1.0.0
     */

    readonly debug: typeof console.debug;

    /**
     * Replaces the timers and `Date.now` with fake ones that only the advance functions move.
     *
     * @example
     * ```ts
     * xJet.useFakeTimers();
     * setTimeout(done, 1000);
     * xJet.advanceTimersByTime(1000); // done runs
     * ```
     *
     * @since 1.1.0
     */

    readonly useFakeTimers: typeof useFakeTimers;

    /**
     * Puts the real timers and `Date.now` back.
     *
     * @example
     * ```ts
     * afterEach(() => xJet.useRealTimers());
     * ```
     *
     * @since 1.1.0
     */

    readonly useRealTimers: typeof useRealTimers;

    /**
     * Drops every scheduled fake timer.
     *
     * @example
     * ```ts
     * xJet.clearAllTimers();
     * xJet.runAllTimers(); // nothing runs
     * ```
     *
     * @since 1.3.0
     */

    readonly clearAllTimers: typeof clearAllTimers;

    /**
     * Runs every fake timer, including the timers that the callbacks schedule.
     *
     * @example
     * ```ts
     * setTimeout(done, 60_000);
     * xJet.runAllTimers(); // done runs
     * ```
     *
     * @since 1.1.0
     */

    readonly runAllTimers: typeof runAllTimers;

    /**
     * Runs every fake timer and lets promises settle after each.
     *
     * @example
     * ```ts
     * await xJet.runAllTimersAsync(); // async work started by the timers also settles
     * ```
     *
     * @since 1.3.0
     */

    readonly runAllTimersAsync: typeof runAllTimersAsync;

    /**
     * Runs only the fake timers that are scheduled now.
     *
     * @example
     * ```ts
     * setInterval(tick, 100);
     * xJet.runOnlyPendingTimers(); // tick runs once
     * ```
     *
     * @since 1.1.0
     */

    readonly runOnlyPendingTimers: typeof runOnlyPendingTimers;

    /**
     * Runs only the fake timers that are scheduled now and lets promises settle after each.
     *
     * @example
     * ```ts
     * await xJet.runOnlyPendingTimersAsync(); // each pending timer runs once
     * ```
     *
     * @since 1.3.0
     */

    readonly runOnlyPendingTimersAsync: typeof runOnlyPendingTimersAsync;

    /**
     * Moves the fake clock forward, running every timer that falls due.
     *
     * @example
     * ```ts
     * setTimeout(done, 1000);
     * xJet.advanceTimersByTime(1000); // done runs
     * ```
     *
     * @since 1.1.0
     */

    readonly advanceTimersByTime: typeof advanceTimersByTime;

    /**
     * Moves the fake clock forward and lets promises settle after each timer.
     *
     * @example
     * ```ts
     * await xJet.advanceTimersByTimeAsync(1000); // timers and the promises they start settle
     * ```
     *
     * @since 2.0.0
     */

    readonly advanceTimersByTimeAsync: typeof advanceTimersByTimeAsync;

    /**
     * Waits one turn of the real event loop, so the promises that already settled run their callbacks.
     *
     * @example
     * ```ts
     * load();
     * await xJet.flushPromises(); // the callbacks of load have run
     * ```
     *
     * @since 2.0.0
     */

    readonly flushPromises: typeof flushPromises;

    /**
     * Waits on the real clock.
     *
     * @example
     * ```ts
     * await xJet.sleep(50); // 50 real milliseconds later
     * ```
     *
     * @since 2.0.0
     */

    readonly sleep: typeof sleep;

    /**
     * Retries a check on the real clock until it passes or the timeout runs out.
     *
     * @example
     * ```ts
     * await xJet.waitFor(() => expect(watcher.changes).toHaveLength(1));
     * ```
     *
     * @since 2.0.0
     */

    readonly waitFor: typeof waitFor;

    /**
     * Removes the ANSI escape sequences from text, so a test compares what a terminal would show.
     *
     * @example
     * ```ts
     * xJet.stripAnsi('\x1b[31mred\x1b[39m'); // 'red'
     * ```
     *
     * @since 2.0.0
     */

    readonly stripAnsi: typeof stripAnsi;
}

/**
 * The snapshot matchers that xJet adds to `expect`.
 *
 * @remarks
 * A snapshot is the value as xjet-expect serializes it.
 * A missing snapshot is written, and one that does not match fails the test, unless `-u` asks to rewrite it.
 * Neither takes `.not`, as in Jest.
 *
 * @example
 * ```ts
 * expect(render(button)).toMatchSnapshot();
 * expect(parse('1 + 2')).toMatchInlineSnapshot();
 * ```
 *
 * @since 2.0.0
 */

export interface SnapshotMatchersInterface {
    /**
     * Compares the value with the next snapshot of the test in `__snapshots__/<spec>.snap`.
     *
     * @param hint - A name for the snapshot, which becomes part of its key
     *
     * @example
     * ```ts
     * expect(ast).toMatchSnapshot('tree'); // the snapshot 'parser > reads: tree 1'
     * ```
     *
     * @since 2.0.0
     */

    toMatchSnapshot(hint?: string): void;

    /**
     * Compares the value with the snapshot written in the call, and writes it there when the call has none.
     *
     * @param snapshot - The snapshot, which xJet writes and updates
     *
     * @example
     * ```ts
     * expect({ a: 1 }).toMatchInlineSnapshot(`
     *     Object {
     *       a: 1
     *     }
     * `);
     * ```
     *
     * @since 2.0.0
     */

    toMatchInlineSnapshot(snapshot?: string): void;
}

/**
 * The global `expect`: the one of xjet-expect, whose result also has the snapshot matchers.
 *
 * @remarks
 * The call with the snapshot matchers comes first, so TypeScript resolves `expect(value)` to it,
 * and the properties of xjet-expect, such as `expect.any` and `expect.assertions`, stay.
 *
 * @example
 * ```ts
 * expect(value).toMatchSnapshot();
 * expect.assertions(1);
 * ```
 *
 * @since 2.0.0
 */

export type ExpectType = ((received: unknown, ...rest: Array<never>) => ReturnType<typeof expect> & SnapshotMatchersInterface) & typeof expect;
