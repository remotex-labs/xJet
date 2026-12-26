/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConstructorLikeType, FunctionLikeType, FunctionType } from '@remotex-labs/xjet-expect';
import type { MockableFunctionInterface, MockOfType, PartialResolvedType } from '@runtime/mock/interfaces/fn-mock.interface';

/**
 * Imports
 */

import { MockState } from '@runtime/states/mock.state';
import { ExecutionError } from '@runtime/errors/execution.error';
import { deepSearchObject, getOwnProperty } from '@runtime/components/object.component';

/**
 * Replaces a property with a getter and a setter that a mock serves.
 *
 * @typeParam T - The object that holds the property
 *
 * @param target - The object that holds the property
 * @param key - The name of the property
 * @returns The {@link MockState} that serves the property
 *
 * @remarks
 * The mock starts with an implementation that returns the current value.
 * Each read calls the mock without arguments and returns what it returns.
 * Each write makes the mock return the written value from then on and records a call with that value.
 * `mockRestore` puts the original value and descriptor back.
 * {@link spyOnImplementation} and {@link mockImplementation} use it for values that are not functions and for getters.
 *
 * @example
 * ```ts
 * const config = { port: 80 };
 * const port = mockDescriptorProperty(config, 'port');
 *
 * port.mockReturnValue(8080);
 * config.port;     // 8080
 * port.mock.calls; // [ [] ]
 * ```
 *
 * @see MockState
 * @since 1.2.0
 */

export function mockDescriptorProperty<T extends object>(target: T, key: string | number | symbol): MockState {
    const original = Reflect.get(<object> target, key);
    const originalDescriptor = Object.getOwnPropertyDescriptor(target, key) || {};
    const mockInstance = new MockState(() => original, () => {
        Reflect.set(target, key, originalDescriptor.value);
        Object.defineProperty(target, key, originalDescriptor);
    }, `xJet.spyOn(${ String(key) })`);
    Object.defineProperty(target, key, {
        get() {
            return mockInstance.apply(this, []);
        },
        set(value: unknown) {
            mockInstance.mockImplementation(() => value);

            return mockInstance.apply(this, [ value ]);
        }
    });

    return mockInstance;
}

/**
 * Creates a standalone mock function, the `xJet.fn` of a spec.
 *
 * @typeParam ReturnType - The return type of the mocked function
 * @typeParam Args - The parameter types of the mocked function
 * @typeParam Context - The `this` type of the mocked function
 *
 * @param implementation - The implementation that the mock runs, or none for a mock that returns `undefined`
 * @param restore - The function that `mockRestore` calls, which may return the implementation to restore
 * @returns The mock, callable like the implementation
 *
 * @remarks
 * The mock is named `xJet.fn()` and replaces nothing, so it suits a callback or a dependency passed by hand.
 * To replace a function where the code under test finds it, use {@link mockImplementation} or `xJet.spyOn` instead.
 *
 * @example
 * ```ts
 * const double = xJet.fn((x: number) => x * 2);
 *
 * double(5);         // 10
 * double.mock.calls; // [ [ 5 ] ]
 * ```
 *
 * @see MockState
 * @see MockableFunctionInterface
 *
 * @since 1.2.0
 */

export function fnImplementation<ReturnType, Args extends Array<unknown>, Context>(
    implementation?: FunctionLikeType<ReturnType, Args, Context>,
    restore?: () => FunctionLikeType<ReturnType, Args, Context> | void
): MockableFunctionInterface<FunctionLikeType<ReturnType, Args, Context>> {
    return <MockableFunctionInterface<FunctionLikeType<ReturnType, Args, Context>>>
        new MockState(implementation, restore, 'xJet.fn()');
}

/**
 * Replaces a class on the global object with a mock that tracks every construction.
 *
 * @typeParam F - The class to mock
 *
 * @param method - The class to mock
 * @param implementation - The implementation that builds each instance, which may return a partial instance
 * @returns The mock that now stands in for the class
 *
 * @remarks
 * A class has a prototype that is not writable, so the mock constructs the original with `new` by default.
 * The implementation, when given, runs in its place and its return value becomes the constructed object.
 *
 * @example
 * ```ts
 * const MockUser = xJet.mock(User, (name, age) => ({ name, age: age + 1 }));
 *
 * new MockUser('Alice', 30); // { name: 'Alice', age: 31 }
 * MockUser.mock.calls;       // [ [ 'Alice', 30 ] ]
 * ```
 *
 * @since 1.2.2
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mockImplementation<F extends abstract new (...args: any) => any>(
    method: F,
    implementation?: (...args: ConstructorParameters<F>) => PartialResolvedType<InstanceType<F>>
): MockableFunctionInterface<(...args: ConstructorParameters<F>) => PartialResolvedType<InstanceType<F>>>;

/**
 * Replaces a function on the global object with a mock that tracks every call.
 *
 * @typeParam F - The function to mock
 *
 * @param method - The function to mock
 * @param implementation - The implementation to run in place of the original, which may return a partial result
 * @returns The mock that now stands in for the function
 *
 * @remarks
 * Without an implementation, the mock still calls the original, so it only records the calls.
 * The `this` value of each call reaches the implementation.
 *
 * @example
 * ```ts
 * const mockGetUser = xJet.mock(getUser, id => ({ id, name: 'Mock User' }));
 *
 * getUser(123);           // { id: 123, name: 'Mock User' }
 * mockGetUser.mock.calls; // [ [ 123 ] ]
 * ```
 *
 * @since 1.2.2
 */

export function mockImplementation<F extends FunctionType>(
    method: F,
    implementation?: (...args: Parameters<F>) => PartialResolvedType<ReturnType<F>>
): MockOfType<F>;

/**
 * Replaces a value on the global object with a mock that serves it.
 *
 * @typeParam Element - The type of the value
 *
 * @param item - The value to mock
 * @param implementation - The function that returns the value to serve in place of the original
 * @returns The mock that serves the value
 *
 * @remarks
 * A value that is not a function becomes a getter that the mock serves, so each read counts as a call.
 * Without an implementation, the getter keeps returning the original value.
 *
 * @example
 * ```ts
 * globalThis.settings = { mode: 'live' };
 * const mode = xJet.mock(settings.mode, () => 'test');
 *
 * settings.mode;   // 'test'
 * mode.mock.calls; // [ [] ]
 * ```
 *
 * @see MockState
 * @since 1.2.0
 */

export function mockImplementation<Element = unknown>(
    item: Element,
    implementation?: () => Element
): MockState<() => Element>;

/**
 * Replaces a function, a class, or a value with a mock, where the code under test finds it.
 *
 * @param element - The function, class, or value to mock
 * @param implementation - The implementation to run in place of the original
 * @returns The {@link MockState} that now stands in for the element
 *
 * @throws ExecutionError - When the element is falsy, or when no object under the global object holds it
 *
 * @remarks
 * It searches the global object for the property that holds the element, with {@link deepSearchObject},
 * and writes the mock to that property, past the `__toESM` getters with {@link getOwnProperty}.
 * A `cjs` bundle that runs as a script puts its functions there,
 * which is why `xJet.mock` of a binding needs that format.
 * An element that is already a mock comes back as it is.
 *
 * - **Class** - a prototype that is not writable makes the mock construct the original with `new`
 * - **Function** - the mock calls the original until it gets another implementation
 * - **Value** - {@link mockDescriptorProperty} turns the property into a getter that the mock serves
 *
 * `mockRestore` writes the original back to the property.
 *
 * @example
 * ```ts
 * const mockedFetch = xJet.mock(fetchData, async () => ({ id: 2, name: 'Custom Test' }));
 *
 * await fetchData();         // { id: 2, name: 'Custom Test' }
 * mockedFetch.mockRestore(); // fetchData is the original again
 * ```
 *
 * @see MockState
 * @see deepSearchObject
 *
 * @since 1.2.0
 */

export function mockImplementation(element: unknown, implementation?: FunctionType): MockState {
    if (!element) throw new ExecutionError('xJet.mock element is not defined');
    if (typeof element === 'function' && (element as MockState).xJetMock) return <MockState> element;

    const findObject = deepSearchObject(globalThis, element, (<FunctionType> element)?.name);
    if (!findObject) {
        throw new ExecutionError(
            'Unable to mock this item: it was not found in any global object.\n' +
            'If you are trying to mock a Proxy object, please use xJet.spyOn() instead.'
        );
    }

    const { parent, key } = getOwnProperty(findObject.parent, findObject.key);
    const method = Reflect.get(parent, key);

    if (typeof method === 'function' && method.prototype && !Object.getOwnPropertyDescriptor(method, 'prototype')?.writable) {
        const mock = new MockState(
            (...args: Array<unknown>) => {
                return new (method as ConstructorLikeType<unknown, Array<unknown>>)(...args);
            },
            () => {
                Reflect.set(parent, key, method);
            }
        );

        Reflect.set(parent, key, mock);
        if (implementation) mock.mockImplementation(implementation);

        return mock;
    }

    if (typeof method === 'function') {
        const mock = new MockState(<FunctionType> method, () => {
            Reflect.set(parent, key, method);
        });

        Reflect.set(parent, key, mock);
        if (implementation) mock.mockImplementation(implementation);

        return mock;
    }

    const mock = mockDescriptorProperty(parent, key);
    if (implementation) mock.mockImplementation(implementation);

    return mock;
}
