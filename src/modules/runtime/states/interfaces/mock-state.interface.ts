/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FunctionLikeType, FunctionType } from '@remotex-labs/xjet-expect';

/**
 * The outcome of one call to a mock.
 *
 * @remarks
 * A call is `'incomplete'` while its implementation runs, then becomes `'return'` or `'throw'`.
 * A mock that calls itself recursively can observe its own call as `'incomplete'`.
 *
 * @example
 * ```ts
 * mockFn.mock.results[0].type; // 'return'
 * ```
 *
 * @since 1.0.0
 */

export type MockInvocationResultType = 'return' | 'throw' | 'incomplete';

/**
 * The recorded result of one call to a mock.
 *
 * @typeParam T - The return type of the mocked function
 *
 * @remarks
 * The mock pushes one entry to `results` for each call before the implementation runs,
 * and replaces it with the outcome when the implementation returns or throws.
 *
 * @example
 * ```ts
 * const mockFn = xJet.fn(() => 42);
 * mockFn();
 *
 * mockFn.mock.results[0]; // { type: 'return', value: 42 }
 * ```
 *
 * @see MockInvocationResultType
 * @since 1.0.0
 */

export interface MockInvocationResultInterface<T> {
    /**
     * The outcome of the call.
     *
     * @remarks
     * - `'return'` - the implementation returned a value
     * - `'throw'` - the implementation threw
     * - `'incomplete'` - the implementation is still running
     *
     * @example
     * ```ts
     * result.type; // 'return'
     * ```
     *
     * @see MockInvocationResultType
     * @since 1.0.0
     */

    type: MockInvocationResultType;

    /**
     * The value of the outcome.
     *
     * @remarks
     * It holds the return value for `'return'`, the thrown value for `'throw'`, and `undefined` for `'incomplete'`.
     *
     * @example
     * ```ts
     * result.value; // 42
     * ```
     *
     * @since 1.0.0
     */

    value: T | (unknown & { type?: never }) | undefined | unknown;
}

/**
 * The recorded calls of a mock, as its `mock` getter returns them.
 *
 * @typeParam F - The mocked function type
 *
 * @remarks
 * Every call adds one entry to `calls`, `contexts`, `instances`, `invocationCallOrder`, and `results`,
 * so the same index refers to the same call in each array.
 * `mockClear` replaces the whole state with empty arrays.
 *
 * @example
 * ```ts
 * const mockFn = xJet.fn((a: number) => a * 2);
 * mockFn(2);
 *
 * mockFn.mock.calls;    // [ [ 2 ] ]
 * mockFn.mock.results;  // [ { type: 'return', value: 4 } ]
 * mockFn.mock.lastCall; // [ 2 ]
 * ```
 *
 * @since 1.0.0
 */

export interface MocksStateInterface<F extends FunctionType> {
    /**
     * The arguments of every call, in call order.
     *
     * @example
     * ```ts
     * mockFn('a', 1);
     * mockFn.mock.calls; // [ [ 'a', 1 ] ]
     * ```
     *
     * @since 1.0.0
     */

    calls: Array<Parameters<F>>;

    /**
     * The arguments of the most recent call, or `undefined` before the first call.
     *
     * @remarks
     * It is set when the call ends, whether the implementation returned or threw.
     *
     * @example
     * ```ts
     * mockFn('a');
     * mockFn('b');
     * mockFn.mock.lastCall; // [ 'b' ]
     * ```
     *
     * @since 1.0.0
     */

    lastCall?: Parameters<F>;

    /**
     * The `this` value of every call, in call order.
     *
     * @remarks
     * A call with `new` records the constructor that `new` targeted.
     *
     * @example
     * ```ts
     * const obj = { method: xJet.fn() };
     * obj.method();
     * obj.method.mock.contexts; // [ obj ]
     * ```
     *
     * @since 1.0.0
     */

    contexts: Array<ThisParameterType<F>>;

    /**
     * The instance of every call, in call order.
     *
     * @remarks
     * A plain call records its `this` value.
     * A call with `new` records the object that the implementation returned when it has a `constructor` property,
     * and otherwise the constructor that `new` targeted.
     *
     * @example
     * ```ts
     * const User = xJet.fn(() => ({ name: 'a' }));
     * new User();
     * User.mock.instances; // [ { name: 'a' } ]
     * ```
     *
     * @since 1.0.0
     */

    instances: Array<ThisParameterType<F>>;

    /**
     * The position of every call among the calls of all mocks, starting from 1.
     *
     * @remarks
     * One counter serves every mock in the suite, so comparing two mocks tells which one ran first.
     *
     * @example
     * ```ts
     * first();
     * second();
     * first.mock.invocationCallOrder[0] < second.mock.invocationCallOrder[0]; // true
     * ```
     *
     * @since 1.0.0
     */

    invocationCallOrder: Array<number>;

    /**
     * The outcome of every call, in call order.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => 42);
     * mockFn();
     * mockFn.mock.results; // [ { type: 'return', value: 42 } ]
     * ```
     *
     * @see MockInvocationResultInterface
     * @since 1.0.0
     */

    results: Array<MockInvocationResultInterface<ReturnType<F>>>;
}

/**
 * A type together with the value that it resolves to, when it is a `PromiseLike`.
 *
 * @typeParam T - The type to inspect
 *
 * @remarks
 * A `PromiseLike` type gives the union of its resolved value and itself.
 * Any other type stays as it is.
 * A mock implementation uses it, so an implementation of an async function may return either form.
 *
 * @example
 * ```ts
 * type A = PromiseValueType<Promise<number>>; // number | Promise<number>
 * type B = PromiseValueType<string>;          // string
 * ```
 *
 * @since 1.0.0
 */

export type PromiseValueType<T> = T | (T extends PromiseLike<infer U> ? U | T : never);

/**
 * The type of an implementation that a mock may run in place of the function it stands in for.
 *
 * @typeParam F - The mocked function type
 *
 * @remarks
 * It keeps the parameters and the `this` type of the original,
 * and widens the return type with {@link PromiseValueType},
 * so an implementation of an async function may also return the plain value.
 *
 * @example
 * ```ts
 * function greet(name: string): string {
 *     return `Hello, ${ name }!`;
 * }
 *
 * const mockGreet: ImplementationType<typeof greet> = name => `Mocked greeting for ${ name }`;
 * ```
 *
 * @since 1.2.2
 */

export type ImplementationType<F extends FunctionType> =
    FunctionLikeType<PromiseValueType<ReturnType<F>>, Parameters<F>, ThisParameterType<F>>


/**
 * Makes every property optional at any depth, leaving functions as they are.
 *
 * @typeParam T - The type to loosen
 *
 * @remarks
 * Mock return values use it, so a test can return only the fields that the code under test reads.
 *
 * @example
 * ```ts
 * const user: DeepPartialType<{ id: number; profile: { name: string } }> = { profile: {} };
 * ```
 *
 * @since 2.0.0
 */

export type DeepPartialType<T> =
    T extends (...args: Array<never>) => unknown ? T
        : T extends object ? { [K in keyof T]?: DeepPartialType<T[K]> } : T;
