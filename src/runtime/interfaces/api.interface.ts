/**
 * The callback that a test body receives when it declares one parameter more than its `.each` case,
 * and must call to finish the test; passing an error fails it.
 *
 * @since 1.0.0
 */

export type DoneCallbackType = (error?: unknown) => void;

/**
 * A test or hook body: synchronous, returning a promise, or taking a {@link DoneCallbackType}.
 *
 * @since 1.0.0
 */

export type CallbackHandlerType = ((done: DoneCallbackType) => void) | (() => unknown);

/**
 * The function that `.each` returns, which registers one test per case.
 *
 * @template T - The arguments of one case
 *
 * @since 1.0.0
 */

export type TestCallbackType<T extends Array<unknown>> = (
    name: string, fn: (...args: [ ...T, DoneCallbackType ]) => unknown, timeout?: number
) => void;

/**
 * The function that `describe.each` returns, which registers one describe per case.
 *
 * @template T - The arguments of one case
 *
 * @since 1.0.0
 */

export type DescribeCallbackType<T extends Array<unknown>> = (name: string, fn: (...args: T) => void) => void;

/**
 * The `.each` overloads shared by `test` and `describe`.
 *
 * @template R - What a case list turns into: {@link TestCallbackType} or {@link DescribeCallbackType}
 *
 * @remarks
 * The name of every case is formatted with `printf` placeholders, such as `%s`, `%d`, `%#` (the index) and `$name` (a template column).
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
     * Cases from a tagged template table, each row given as one object keyed by the column headings.
     *
     * @since 1.0.0
     */

    <T extends Array<unknown>>(table: TemplateStringsArray, ...values: T): EachResultType<R, [ Record<string, T[number]> ]>;

    /**
     * Cases from one table; a row that is an array spreads into the arguments, any other row is one argument.
     *
     * @since 2.0.0
     */

    <T>(table: ReadonlyArray<T>): EachResultType<R, T extends ReadonlyArray<unknown> ? [ ...T ] : [ T ]>;

    /**
     * Cases given one per argument, each passed whole as the only argument.
     *
     * @since 1.0.0
     */

    <T>(...cases: Array<T>): EachResultType<R, [ T ]>;
}

/**
 * Picks the callback type that `.each` returns for `test` or `describe`.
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
 * Modifiers chain, such as `test.only.each(...)`, and conflicting ones such as `.skip.only` throw.
 *
 * @since 1.0.0
 */

export interface TestDirectiveInterface {
    /**
     * Registers a test.
     *
     * @param name - The test name
     * @param fn - The body, omitted for a todo
     * @param timeout - The timeout in milliseconds, the configured default when omitted
     *
     * @since 1.0.0
     */

    (name: string, fn?: CallbackHandlerType, timeout?: number): void;

    /**
     * Registers one test per case.
     *
     * @since 1.0.0
     */

    each: EachInterface<'test'>;

    /**
     * Registers tests that are reported as skipped and never run.
     *
     * @since 1.0.0
     */

    readonly skip: TestDirectiveInterface;

    /**
     * Registers tests that run alone: when any test or describe of the suite is `.only`, every other test is skipped.
     *
     * @since 1.0.0
     */

    readonly only: TestDirectiveInterface;

    /**
     * Registers tests that are reported as todo; a body, if given, never runs.
     *
     * @since 1.0.0
     */

    readonly todo: TestDirectiveInterface;

    /**
     * Registers tests that are expected to fail: a failure passes and a pass fails.
     *
     * @since 1.0.0
     */

    readonly failing: TestDirectiveInterface;
}

/**
 * The `describe` global.
 *
 * @remarks
 * A describe body must be synchronous; it runs once to collect the tests inside.
 *
 * @since 1.0.0
 */

export interface DescribeDirectiveInterface {
    /**
     * Registers a group of tests.
     *
     * @param name - The group name
     * @param fn - The body that declares the tests and hooks of the group
     *
     * @since 1.0.0
     */

    (name: string, fn: () => void): void;

    /**
     * Registers one describe per case.
     *
     * @since 1.0.0
     */

    each: EachInterface<'describe'>;

    /**
     * Registers a group whose tests are all skipped.
     *
     * @since 1.0.0
     */

    readonly skip: DescribeDirectiveInterface;

    /**
     * Registers a group whose tests run alone.
     *
     * @since 1.0.0
     */

    readonly only: DescribeDirectiveInterface;
}

/**
 * A hook global: `beforeAll`, `afterAll`, `beforeEach`, or `afterEach`.
 *
 * @param fn - The hook body
 * @param timeout - The timeout in milliseconds, the configured default when omitted
 *
 * @since 1.0.0
 */

export type HookDirectiveType = (fn: CallbackHandlerType, timeout?: number) => void;
