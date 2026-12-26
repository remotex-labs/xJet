/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { MockState } from '@runtime/states/mock.state';
import type { FunctionType } from '@remotex-labs/xjet-expect';

/**
 * A mock of a function or a class, callable and constructible like the original, with the {@link MockState} API.
 *
 * @typeParam F - The function or class type that the mock stands in for
 *
 * @remarks
 * A mock is a {@link MockState} instance that is also callable,
 * so it keeps the parameters and the `this` type of the original and also records every call.
 * The construct signature lets a mock of a class run with `new`.
 *
 * @example
 * ```ts
 * const add: MockableFunctionInterface<(a: number, b: number) => number> = xJet.fn((a, b) => a + b);
 *
 * add(1, 2);      // 3
 * add.mock.calls; // [ [ 1, 2 ] ]
 * ```
 *
 * @see MockState
 * @since 1.0.0
 */

export interface MockableFunctionInterface<F extends FunctionType> extends MockState<F> {
    /**
     * The construct signature, for a mock that runs with `new`.
     *
     * @example
     * ```ts
     * const User = xJet.fn((name: string) => ({ name }));
     * new User('a'); // { name: 'a' }
     * ```
     *
     * @since 1.0.0
     */

    new(...args: Parameters<F>): ReturnType<F>;

    /**
     * The call signature, which keeps the `this` type and the parameters of the original.
     *
     * @example
     * ```ts
     * const add = xJet.fn((a: number, b: number) => a + b);
     * add(1, 2); // 3
     * ```
     *
     * @since 1.0.0
     */

    (this: ThisParameterType<F>, ...args: Parameters<F>): ReturnType<F>;
}

/**
 * The return type that a mock implementation may give, with the properties of the value made optional.
 *
 * @typeParam T - The return type of the original
 *
 * @remarks
 * A `PromiseLike` type becomes a promise of its resolved value with every property optional.
 * The type `never` becomes `void`, so a function that never returns still accepts an implementation.
 * Any other type has its properties made optional.
 * A spy uses it so an implementation can return a partial object without a cast.
 *
 * @example
 * ```ts
 * type MaybeUser = PartialResolvedType<User>;               // Partial<User>
 * type MaybeAsyncUser = PartialResolvedType<Promise<User>>; // Promise<Partial<User>>
 * type MaybeNever = PartialResolvedType<never>;             // void
 * ```
 *
 * @since 1.2.2
 */

export type PartialResolvedType<T> =
    [ T ] extends [ never ]
        ? void : T extends PromiseLike<infer U>
            ? Promise<Partial<U>>
            : Partial<T>;

/**
 * The type of `xJet.fn()` or `xJet.mock()` for a function, so a mock can be declared without casts.
 *
 * @typeParam F - The mocked function, such as `typeof readFile`
 *
 * @remarks
 * It is an alias of {@link MockableFunctionInterface} with a shorter name for test code.
 *
 * @example
 * ```ts
 * let read: MockOfType<typeof readFile>;
 * read = xJet.mock(readFile);
 * read.mockResolvedValue('text');
 * await read('a.txt'); // 'text'
 * ```
 *
 * @since 2.0.0
 */

export type MockOfType<F extends FunctionType> = MockableFunctionInterface<(this: ThisParameterType<F>, ...args: Parameters<F>) => PartialResolvedType<ReturnType<F>>>;

/**
 * The type of `xJet.spyOn(target, key)` for a method or a property.
 *
 * @typeParam T - The object that owns the method
 * @typeParam K - The method or property name
 *
 * @remarks
 * A method gives a callable {@link MockableFunctionInterface}.
 * Any other property gives a {@link MockState} of a getter that returns its value.
 *
 * @example
 * ```ts
 * let exists: SpyOfType<typeof fs, 'existsSync'>;
 * exists = xJet.spyOn(fs, 'existsSync');
 * exists.mockReturnValue(true);
 * fs.existsSync('missing'); // true
 * ```
 *
 * @since 2.0.0
 */

export type SpyOfType<T, K extends keyof T> = T[K] extends FunctionType ? MockOfType<T[K]> : MockState<() => T[K]>;
