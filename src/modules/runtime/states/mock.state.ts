/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FunctionType } from '@remotex-labs/xjet-expect';
import type { DeepPartialType } from '@runtime/states/interfaces/mock-state.interface';
import type { MockInvocationResultInterface } from '@runtime/states/interfaces/mock-state.interface';
import type { ImplementationType, MocksStateInterface } from '@runtime/states/interfaces/mock-state.interface';

/**
 * Imports
 */

import { unstubAll } from '@runtime/mock/stub.mock';

/**
 * The name of a mock that gets no name of its own.
 *
 * @remarks
 * `xJet.mock` and `xJet.spyOn` pass their own names, so only a {@link MockState} built without one carries it.
 *
 * @since 1.0.0
 */

const DEFAULT_MOCK_NAME = 'xJet.mock()';

/**
 * The number of mock calls made in this suite, across every mock.
 *
 * @remarks
 * Each call stores the next value in its mock's `invocationCallOrder`,
 * so the call order of two different mocks can be compared, as in Jest.
 *
 * @since 2.0.0
 */

let invocationCounter = 0;

/**
 * A mock of a function or a class, callable like the original, that records every call.
 *
 * @typeParam F - The function signature that the mock stands in for
 *
 * @remarks
 * The constructor returns a proxy around the instance,
 * so the mock is a function that runs its implementation and an object with the configuration methods.
 * Each call takes the next one-time implementation when one is queued, and otherwise the default implementation.
 * A mock without an implementation returns `undefined`.
 *
 * `xJet.fn`, `xJet.mock`, and `xJet.spyOn` create the instances.
 * Use `mockClear` to forget the calls, `mockReset` to also drop the implementations,
 * and `mockRestore` to go back to the original.
 *
 * @example
 * ```ts
 * const mockFn = new MockState();
 *
 * mockFn.mockReturnValue('default');
 * mockFn.mockReturnValueOnce('first call');
 *
 * mockFn();          // 'first call'
 * mockFn();          // 'default'
 * mockFn.mock.calls; // [ [], [] ]
 * ```
 *
 * @since 1.0.0
 */

export class MockState<F extends FunctionType = FunctionType> extends Function {
    /**
     * Every mock that was created, held weakly, so `clearAllMocks` and its kin can reach them.
     *
     * @remarks
     * The set is created on first use, so importing this file runs nothing.
     * A weak reference lets a mock that no test reaches any more be collected.
     *
     * @example
     * ```ts
     * xJet.fn();
     * MockState.mocks.size; // one more than before
     * ```
     *
     * @since 2.0.0
     */

    static get mocks(): Set<WeakRef<MockState>> {
        return MockState.registry ??= new Set();
    }

    /**
     * The name of the mock, which failure messages and `util.inspect` print.
     *
     * @example
     * ```ts
     * xJet.fn().name; // 'xJet.fn()'
     * ```
     *
     * @since 1.0.0
     */

    override name: string;

    /**
     * The flag that marks the function as an xJet mock.
     *
     * @remarks
     * `xJet.mock` and `xJet.spyOn` read it to hand back a mock that already exists instead of wrapping it again.
     *
     * @example
     * ```ts
     * xJet.fn().xJetMock; // true
     * ```
     *
     * @since 1.0.0
     */

    readonly xJetMock: boolean = true;

    /**
     * Marks the function as a mock for Jest's `expect`, so its mock matchers accept it.
     *
     * @example
     * ```ts
     * xJet.fn()._isMockFunction; // true
     * ```
     *
     * @since 2.0.0
     */

    readonly _isMockFunction: boolean = true;

    /**
     * The registry behind {@link MockState.mocks}, created on first use.
     *
     * @since 2.0.0
     */

    private static registry?: Set<WeakRef<MockState>>;

    /**
     * The recorded calls of the mock.
     *
     * @remarks
     * Each call appends to its arrays, and `mockClear` replaces it with a fresh state.
     * The public `mock` getter returns a frozen shallow copy of it.
     *
     * @since 1.0.0
     */

    private state: MocksStateInterface<F>;

    /**
     * The one-time implementations, used first-in first-out, one for each call.
     *
     * @remarks
     * `mockImplementationOnce` and the other `Once` methods push to it.
     * A call takes the oldest entry, and the default implementation serves calls once the queue is empty.
     *
     * @since 1.0.0
     */

    private queuedImplementations: Array<ImplementationType<F>> = [];

    /**
     * The default implementation, which serves every call without a queued one-time implementation.
     *
     * @remarks
     * It starts as the implementation that the constructor received.
     * `mockImplementation` and the value methods replace it, `mockReset` sets it to `undefined`,
     * and `mockRestore` sets it back to the original.
     * While it is `undefined`, the mock returns `undefined`.
     *
     * @since 1.0.0
     */

    private implementation: ImplementationType<F> | undefined;

    /**
     * The implementation that the constructor received, which `mockRestore` returns to.
     *
     * @remarks
     * Without one, it is a function that returns `undefined`.
     * Property reads that the mock itself does not answer also fall through to it.
     *
     * @since 1.0.0
     */

    private readonly originalImplementation: ImplementationType<F>;

    /**
     * The cleanup function that `mockRestore` calls, such as one that puts a replaced method back.
     *
     * @remarks
     * When it returns a function, `mockRestore` uses that as the implementation instead of the original.
     *
     * @since 1.0.0
     */

    private readonly restore?: () => F | void;

    /**
     * Creates a mock and returns the proxy that stands in for it.
     *
     * @param implementation - The implementation to run, or none for a mock that returns `undefined`
     * @param restore - The cleanup function that `mockRestore` calls
     * @param name - The name that failure messages print, `xJet.mock()` by default
     *
     * @remarks
     * The constructor returns a proxy, not the instance itself.
     * Its `apply` trap runs a plain call, its `construct` trap runs a call with `new`,
     * and its `get` trap reads a property from the mock first and from the original implementation after.
     * The proxy joins {@link MockState.mocks}, so `clearAllMocks` and its kin reach it.
     *
     * @example
     * ```ts
     * const mockFn = new MockState((a: number) => a + 1, undefined, 'increment');
     *
     * mockFn(1);   // 2
     * mockFn.name; // 'increment'
     * ```
     *
     * @see ImplementationType
     * @since 1.0.0
     */

    constructor(implementation?: F, restore?: () => F | void, name?: string) {
        super();
        this.name = name ?? DEFAULT_MOCK_NAME;
        this.state = this.initState();
        this.implementation = implementation || undefined;

        this.restore = restore;
        this.originalImplementation = implementation || ((): ReturnType<F> => <ReturnType<F>> undefined);

        const proxy = <this> new Proxy(this, {
            get: this.invokeGet,
            apply: this.invokeFunction,
            construct: <ProxyHandler<object>['construct']> this.invokeClass
        });

        MockState.mocks.add(new WeakRef(proxy));

        return proxy;
    }

    /**
     * Returns the name of the mock, as Jest's mock matchers print it.
     *
     * @returns The name given to the mock, or the default name
     *
     * @remarks
     * It reads the same value as the `name` field, which `mockName` sets.
     *
     * @example
     * ```ts
     * xJet.fn().mockName('onSave').getMockName(); // 'onSave'
     * ```
     *
     * @since 2.0.0
     */

    getMockName(): string {
        return this.name;
    }

    /**
     * Sets the name that failure messages print for the mock.
     *
     * @param name - The new name
     * @returns The mock, for chaining
     *
     * @remarks
     * It replaces the name that the mock got when it was created.
     *
     * @example
     * ```ts
     * const onSave = xJet.fn().mockName('onSave');
     * onSave.getMockName(); // 'onSave'
     * ```
     *
     * @since 2.0.0
     */

    mockName(name: string): this {
        this.name = name;

        return this;
    }

    /**
     * Returns a frozen snapshot of the recorded calls.
     *
     * @returns A shallow copy of the {@link MocksStateInterface} of the mock, frozen at the top level
     *
     * @remarks
     * The copy is shallow, so its arrays are the live arrays of the mock and later calls still appear in them.
     * `mockClear` replaces the state, so a snapshot taken before it keeps the old arrays.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn();
     * mockFn('a');
     *
     * mockFn.mock.calls;    // [ [ 'a' ] ]
     * mockFn.mock.lastCall; // [ 'a' ]
     * ```
     *
     * @see MocksStateInterface
     * @since 1.0.0
     */

    get mock(): Readonly<MocksStateInterface<F>> {
        return Object.freeze({ ...this.state });
    }

    /**
     * Returns the implementation that the mock was created with.
     *
     * @returns The original implementation, or a function that returns `undefined` when there was none
     *
     * @remarks
     * It stays the same whatever implementation the mock runs now,
     * so a test can still call the original behavior while the mock is configured otherwise.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn((x: number) => x * 2);
     * mockFn.mockImplementation((x: number) => x * 3);
     *
     * mockFn(5);          // 15
     * mockFn.original(5); // 10
     * ```
     *
     * @since 1.0.0
     */

    get original(): F {
        return <F> this.originalImplementation;
    }

    /**
     * Forgets every recorded call and keeps the implementations.
     *
     * @returns The mock, for chaining
     *
     * @remarks
     * It replaces the recorded state with empty arrays.
     * The default implementation and the queued one-time implementations stay as they are.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn();
     * mockFn('first call');
     *
     * mockFn.mockClear();
     * mockFn.mock.calls; // []
     * ```
     *
     * @see MocksStateInterface
     * @since 1.0.0
     */

    mockClear(): this {
        this.state = this.initState();

        return this;
    }

    /**
     * Forgets every recorded call and drops every implementation.
     *
     * @returns The mock, for chaining
     *
     * @remarks
     * It runs `mockClear`, empties the queue of one-time implementations, and drops the default implementation,
     * so the mock returns `undefined` until it gets a new implementation, as in Jest.
     * Use `mockRestore` to go back to the original implementation instead.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => 'default');
     * mockFn.mockImplementationOnce(() => 'first call');
     *
     * mockFn.mockReset();
     * mockFn(); // undefined
     * ```
     *
     * @see mockClear
     * @since 1.0.0
     */

    mockReset(): this {
        this.mockClear();
        this.queuedImplementations = [];
        this.implementation = undefined;

        return this;
    }

    /**
     * Resets the mock and puts the original back.
     *
     * @returns The mock, for chaining
     *
     * @remarks
     * It runs `mockReset`, then calls the cleanup function,
     * which puts a replaced method or property back on its object.
     * When the cleanup function returns a function, that becomes the implementation,
     * and otherwise the original implementation does.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn((x: number) => x * 2);
     * mockFn.mockImplementation((x: number) => x * 3);
     * mockFn(5); // 15
     *
     * mockFn.mockRestore();
     * mockFn(5); // 10
     * ```
     *
     * @see mockClear
     * @see mockReset
     *
     * @since 1.0.0
     */

    mockRestore(): this {
        this.mockReset();
        const restore = this.restore?.();
        if (typeof restore === 'function') this.implementation = restore;
        else this.implementation = this.originalImplementation;

        return this;
    }

    /**
     * Returns the default implementation of the mock.
     *
     * @returns The default implementation, or `undefined` after `mockReset`
     *
     * @remarks
     * It ignores the queue of one-time implementations, so it shows what calls run once that queue is empty.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => 'default');
     * mockFn.getMockImplementation()(); // 'default'
     *
     * mockFn.mockImplementation(() => 'new implementation');
     * mockFn.getMockImplementation()(); // 'new implementation'
     * ```
     *
     * @since 1.0.0
     */

    getMockImplementation(): ImplementationType<F> | undefined {
        return this.implementation;
    }

    /**
     * Takes the implementation that the next call runs.
     *
     * @returns The oldest queued one-time implementation, or the default implementation when the queue is empty
     *
     * @remarks
     * It removes the one-time implementation that it returns from the queue, so calling it consumes that entry.
     * Every call of the mock goes through it.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => 'default');
     * mockFn.mockImplementationOnce(() => 'first call');
     *
     * mockFn.getNextImplementation()(); // 'first call'
     * mockFn.getNextImplementation()(); // 'default'
     * ```
     *
     * @since 1.0.0
     */

    getNextImplementation(): ImplementationType<F> | undefined {
        return this.queuedImplementations.length ? this.queuedImplementations.shift() : this.implementation;
    }

    /**
     * Sets the default implementation of the mock.
     *
     * @param fn - The implementation to run
     * @returns The mock, for chaining
     *
     * @remarks
     * It serves every call that no queued one-time implementation takes,
     * until another call replaces it or `mockReset` or `mockRestore` runs.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn();
     * mockFn.mockImplementation((x: number) => x * 2);
     *
     * mockFn(5); // 10
     * ```
     *
     * @see mockRestore
     * @see mockImplementationOnce
     *
     * @since 1.0.0
     */

    mockImplementation(fn: ImplementationType<F>): this {
        this.implementation = fn;

        return this;
    }

    /**
     * Queues an implementation for one call.
     *
     * @param fn - The implementation to run on a single call
     * @returns The mock, for chaining
     *
     * @remarks
     * Queued implementations run in the order they were added, one for each call.
     * Once the queue is empty, the default implementation serves the calls again.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => 'default');
     * mockFn.mockImplementationOnce(() => 'first call').mockImplementationOnce(() => 'second call');
     *
     * mockFn(); // 'first call'
     * mockFn(); // 'second call'
     * mockFn(); // 'default'
     * ```
     *
     * @see mockReset
     * @see mockImplementation
     *
     * @since 1.0.0
     */

    mockImplementationOnce(fn: ImplementationType<F>): this {
        this.queuedImplementations.push(fn);

        return this;
    }

    /**
     * Makes every call return the same value.
     *
     * @param value - The value to return, which may be partial at any depth
     * @returns The mock, for chaining
     *
     * @remarks
     * It sets a default implementation that returns the value, so it replaces any earlier default implementation.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn();
     * mockFn.mockReturnValue(42);
     *
     * mockFn();           // 42
     * mockFn('anything'); // 42
     * ```
     *
     * @see mockImplementation
     * @see mockReturnValueOnce
     *
     * @since 2.0.0
     */

    mockReturnValue(value: DeepPartialType<ReturnType<F>>): this {
        this.mockImplementation(() => value);

        return this;
    }

    /**
     * Queues a return value for one call.
     *
     * @param value - The value to return on a single call, which may be partial at any depth
     * @returns The mock, for chaining
     *
     * @remarks
     * It queues a one-time implementation that returns the value.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => 'default');
     * mockFn.mockReturnValueOnce(42).mockReturnValueOnce('string value');
     *
     * mockFn(); // 42
     * mockFn(); // 'string value'
     * mockFn(); // 'default'
     * ```
     *
     * @see mockReturnValue
     * @see mockImplementationOnce
     *
     * @since 2.0.0
     */

    mockReturnValueOnce(value: DeepPartialType<ReturnType<F>>): this {
        this.mockImplementationOnce(() => value);

        return this;
    }

    /**
     * Makes every call return a promise that resolves to the value.
     *
     * @param value - The value that the promise resolves to, which may be partial at any depth
     * @returns The mock, for chaining
     *
     * @remarks
     * It sets a default implementation that returns `Promise.resolve(value)`, a new promise for each call.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn();
     * mockFn.mockResolvedValue('resolved value');
     *
     * await mockFn(); // 'resolved value'
     * ```
     *
     * @see mockRejectedValue
     * @see mockImplementation
     * @see mockResolvedValueOnce
     *
     * @since 2.0.0
     */

    mockResolvedValue(value: DeepPartialType<Awaited<ReturnType<F>>>): this {
        this.mockImplementation(() => <ReturnType<F>> Promise.resolve(value));

        return this;
    }

    /**
     * Queues a promise that resolves to the value for one call.
     *
     * @param value - The value that the promise resolves to on a single call, which may be partial at any depth
     * @returns The mock, for chaining
     *
     * @remarks
     * It queues a one-time implementation that returns `Promise.resolve(value)`.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => Promise.resolve('default'));
     * mockFn.mockResolvedValueOnce('first call');
     *
     * await mockFn(); // 'first call'
     * await mockFn(); // 'default'
     * ```
     *
     * @see mockResolvedValue
     * @see mockRejectedValueOnce
     * @see mockImplementationOnce
     *
     * @since 2.0.0
     */

    mockResolvedValueOnce(value: DeepPartialType<Awaited<ReturnType<F>>>): this {
        this.mockImplementationOnce(() => <ReturnType<F>> Promise.resolve(value));

        return this;
    }

    /**
     * Makes every call return a promise that rejects with the value.
     *
     * @param value - The reason that the promise rejects with
     * @returns The mock, for chaining
     *
     * @remarks
     * It sets a default implementation that returns `Promise.reject(value)`, a new promise for each call.
     * The call itself does not throw, so its result is recorded as `'return'`.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn();
     * mockFn.mockRejectedValue(new Error('Something went wrong'));
     *
     * await expect(mockFn()).rejects.toThrow('Something went wrong'); // passes
     * ```
     *
     * @see mockResolvedValue
     * @see mockImplementation
     * @see mockRejectedValueOnce
     *
     * @since 2.0.0
     */

    mockRejectedValue(value: unknown): this {
        this.mockImplementation(() => <ReturnType<F>> Promise.reject(value));

        return this;
    }

    /**
     * Queues a promise that rejects with the value for one call.
     *
     * @param value - The reason that the promise rejects with on a single call
     * @returns The mock, for chaining
     *
     * @remarks
     * It queues a one-time implementation that returns `Promise.reject(value)`.
     *
     * @example
     * ```ts
     * const mockFn = xJet.fn(() => Promise.resolve('success'));
     * mockFn.mockRejectedValueOnce(new Error('first error'));
     *
     * await expect(mockFn()).rejects.toThrow('first error'); // passes
     * await mockFn();                                        // 'success'
     * ```
     *
     * @see mockRejectedValue
     * @see mockResolvedValueOnce
     * @see mockImplementationOnce
     *
     * @since 2.0.0
     */

    mockRejectedValueOnce(value: unknown): this {
        this.mockImplementationOnce(() => <ReturnType<F>> Promise.reject(value));

        return this;
    }

    /**
     * Returns the text that Node.js `util.inspect` shows for the mock.
     *
     * @returns The text `<Mock Constructor name>`, with the name of the mock
     *
     * @remarks
     * Node.js calls the method under `Symbol.for('nodejs.util.inspect.custom')`
     * when it inspects the mock, such as in `console.log` or the REPL.
     *
     * @example
     * ```ts
     * console.log(xJet.fn().mockName('myMock')); // <Mock Constructor myMock>
     * ```
     *
     * @see https://nodejs.org/api/util.html#util_custom_inspection_functions_on_objects
     * @since 1.0.0
     */

    [Symbol.for('nodejs.util.inspect.custom')](): string {
        return `<Mock Constructor ${ this.name }>`;
    }

    /**
     * Creates an empty recorded state.
     *
     * @returns A state with empty arrays and no last call
     *
     * @remarks
     * The constructor and `mockClear` call it, so every array is new and a snapshot taken earlier keeps its own.
     *
     * @since 1.0.0
     */

    private initState(): MocksStateInterface<F> {
        return {
            calls: [],
            results: [],
            lastCall: undefined,
            contexts: [],
            instances: [],
            invocationCallOrder: []
        };
    }

    /**
     * Runs one call of the mock and records it.
     *
     * @param thisArg - The `this` value of the call
     * @param args - The arguments of the call
     * @returns What the implementation returned, or `undefined` without an implementation
     *
     * @throws unknown - Whatever the implementation throws, after it records the call as `'throw'`
     *
     * @remarks
     * It takes the next implementation, then records the arguments, the `this` value, and the call order.
     * An `'incomplete'` result holds the place of the call while the implementation runs,
     * and the outcome replaces it once the implementation returns or throws.
     * The last call is set in both cases.
     *
     * @since 1.0.0
     */

    private invoke(thisArg: ThisParameterType<F>, args: Parameters<F>): ReturnType<F> | undefined {
        const impl = <FunctionType> this.getNextImplementation();

        this.state.calls.push(args);
        this.state.contexts.push(thisArg);
        this.state.invocationCallOrder.push(++invocationCounter);

        let result: MockInvocationResultInterface<ReturnType<F>>;
        const index = this.state.results.push({ value: undefined, type: 'incomplete' }) - 1;

        if (impl) {
            try {
                const value = Reflect.apply(impl, <ThisParameterType<F>> thisArg, args);
                result = { type: 'return', value };
            } catch (error) {
                this.state.results[index] = {
                    type: 'throw',
                    value: error
                };

                this.state.lastCall = args;
                throw error;
            }
        } else {
            result = { type: 'return', value: undefined };
        }

        this.state.lastCall = args;
        this.state.results[index] = result;

        return <ReturnType<F>> result.value;
    }

    /**
     * The `get` trap of the proxy, which reads a property from the mock or from the original implementation.
     *
     * @param target - The mock instance
     * @param property - The property to read
     * @returns The value of the property on the mock, or on the original implementation when the mock lacks it
     *
     * @remarks
     * The mock answers every property that it or its prototype chain has, such as its methods and `name`.
     * Any other property, such as a static member of a mocked class, comes from the original implementation.
     *
     * @since 1.0.0
     */

    private invokeGet(target: this, property: string | symbol): unknown {
        const isProperty = Reflect.has(target, property);
        if (isProperty) return Reflect.get(target, property);

        return Reflect.get(target.originalImplementation, property);
    }

    /**
     * The `construct` trap of the proxy, which runs a call with `new`.
     *
     * @param target - The mock instance
     * @param argArray - The arguments of the call
     * @param newTarget - The constructor that `new` targeted
     * @returns The object that the implementation returned, or `newTarget` when it returned something else
     *
     * @remarks
     * The implementation runs with `newTarget` as its `this` value, not with a fresh instance.
     * It records the returned object as the instance when it has a `constructor` property, and `newTarget` otherwise.
     *
     * @since 1.0.0
     */

    private invokeClass(target: this, argArray: Parameters<F>, newTarget: object): object {
        const result = target.invoke.call(target, <ThisParameterType<F>> newTarget, argArray);
        const isClassInstance = typeof result === 'object' && result !== null && 'constructor' in result;
        target.state.instances.push(isClassInstance ? <ThisParameterType<F>> result : <ThisParameterType<F>> newTarget);

        return typeof result === 'object' ? <object> result : newTarget;
    }

    /**
     * The `apply` trap of the proxy, which runs a plain call.
     *
     * @param target - The mock instance
     * @param thisArg - The `this` value of the call
     * @param argumentsList - The arguments of the call
     * @returns What the implementation returned
     *
     * @remarks
     * It records the `this` value as the instance of the call, as Jest does for a plain call,
     * then hands the call to `invoke`.
     *
     * @since 1.0.0
     */

    private invokeFunction(target: this, thisArg: ThisParameterType<F>, argumentsList: Parameters<F>): ReturnType<F> | undefined {
        target.state.instances.push(thisArg);

        return target.invoke.call(target, thisArg, argumentsList);
    }
}

/**
 * Runs an action on every mock that is still alive, and drops the ones that were collected.
 *
 * @param action - What to do with each mock
 *
 * @remarks
 * The registry holds weak references, so a mock that no test can reach any more is cleaned up here.
 *
 * @since 2.0.0
 */

function forEachMock(action: (mock: MockState) => void): void {
    for (const ref of MockState.mocks) {
        const mock = ref.deref();
        if (mock) action(mock);
        else MockState.mocks.delete(ref);
    }
}

/**
 * Clears the recorded calls of every mock, keeping their implementations.
 *
 * @remarks
 * It runs `mockClear` on every mock that is still alive.
 * The `clearMocks` option runs it before each test.
 *
 * @example
 * ```ts
 * xJet.clearAllMocks();
 * mockFn.mock.calls; // []
 * ```
 *
 * @since 1.0.0
 */

export function clearAllMocks(): void {
    forEachMock(mock => mock.mockClear());
}

/**
 * Clears every mock and drops their implementations, so each returns `undefined`.
 *
 * @remarks
 * It runs `mockReset` on every mock that is still alive.
 * The `resetMocks` option runs it before each test.
 *
 * @example
 * ```ts
 * xJet.resetAllMocks();
 * mockFn(); // undefined
 * ```
 *
 * @since 1.0.0
 */

export function resetAllMocks(): void {
    forEachMock(mock => mock.mockReset());
}

/**
 * Puts the original back in place of every mock and spy, and undoes every stub.
 *
 * @remarks
 * It runs `mockRestore` on every mock that is still alive, then `unstubAll`,
 * so the globals and environment variables that `stubGlobal` and `stubEnv` changed are back as well.
 * The `restoreMocks` option runs it before each test.
 *
 * @example
 * ```ts
 * xJet.restoreAllMocks();
 * user.getName(); // the original method runs again
 * ```
 *
 * @since 1.0.0
 */

export function restoreAllMocks(): void {
    forEachMock(mock => mock.mockRestore());
    unstubAll();
}
