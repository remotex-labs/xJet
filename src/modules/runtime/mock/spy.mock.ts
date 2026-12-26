/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { SpyOfType } from '@runtime/mock/interfaces/fn-mock.interface';
import type { ConstructorLikeType, FunctionLikeType, FunctionType } from '@remotex-labs/xjet-expect';
import type { MockProxyInterface, MockProxyStateInterface } from '@runtime/mock/interfaces/spy-mock.interface';

/**
 * Imports
 */

import { MockState } from '@runtime/states/mock.state';
import { mockDescriptorProperty } from '@runtime/mock/fn.mock';
import { ExecutionError } from '@runtime/errors/execution.error';
import { deepSearchObject, getOwnProperty } from '@runtime/components/object.component';

/**
 * Checks whether a property exists only through the `get` trap of a proxy.
 *
 * @typeParam T - The type of the object
 *
 * @param obj - The object to inspect
 * @param key - The property to check
 * @returns `true` when the `in` operator misses the property but reading it gives a value other than `undefined`
 *
 * @remarks
 * A proxy with a `get` trap and no `has` trap answers reads for properties that the `in` operator never sees.
 * A getter or an inherited property is visible to `in`, so it does not count.
 * {@link spyOnImplementation} uses it to route such a property to {@link spyOnProxyGet}.
 *
 * @example
 * ```ts
 * const proxy = new Proxy({}, { get: (target, prop) => (prop === 'dynamic' ? 'value' : undefined) });
 *
 * isProxyProperty(proxy, 'dynamic');      // true
 * isProxyProperty({ name: 'a' }, 'name'); // false
 * ```
 *
 * @since 1.2.0
 */

export function isProxyProperty<T extends object>(obj: T, key: keyof T): boolean {
    return !(key in obj) && Reflect.get(obj, key) !== undefined;
}

/**
 * Checks whether a value has the `__isMockProxy__` marker of a mock proxy.
 *
 * @param value - The value to check
 * @returns `true` when the value is an object and the `in` operator finds `__isMockProxy__` on it
 *
 * @remarks
 * The check uses the `in` operator.
 * A proxy from {@link createMockProxy} has no `has` trap and an empty target,
 * so the check does not see its marker and returns `false` for it.
 *
 * @example
 * ```ts
 * isMockProxy({ name: 'Test' });          // false
 * isMockProxy({ __isMockProxy__: true }); // true
 * isMockProxy(createMockProxy({ a: 1 })); // false
 * ```
 *
 * @since 1.2.2
 */

export function isMockProxy(value: Record<symbol, unknown>): boolean {
    return (value && typeof value === 'object' && '__isMockProxy__' in value);
}

/**
 * Wraps an object in a proxy whose property reads a test can replace.
 *
 * @typeParam T - The type of the object to wrap
 *
 * @param target - The object to wrap
 * @returns The proxy, which reads through to the target until a mock replaces a property
 *
 * @remarks
 * The proxy answers `__isMockProxy__` with `true` and `__MockMap__` with its {@link MockProxyStateInterface}.
 * Every other read goes, in order, to the custom getter when one is set,
 * to the entry in `mocks` when the property has one, and otherwise to the target.
 * The proxy wraps an empty object and has only a `get` trap,
 * so the `in` operator, `Object.keys`, and assignments act on that empty object, not on the target.
 *
 * @example
 * ```ts
 * const user = createMockProxy({ name: 'John', getAge: () => 30 });
 * user.name; // 'John'
 *
 * user.__MockMap__.mocks.set('getAge', () => 25);
 * user.getAge(); // 25
 * ```
 *
 * @see MockProxyStateInterface
 * @since 1.2.2
 */

export function createMockProxy<T extends object>(target: T): MockProxyInterface {
    const state: MockProxyStateInterface = {
        mocks: new Map(),
        customGetter: null
    };

    const handler: ProxyHandler<T> = {
        get(_target, prop, receiver) {
            if (prop === '__isMockProxy__') return true;
            if (prop === '__MockMap__') return state;

            if (state.customGetter) {
                return state.customGetter(target, prop, receiver);
            }

            if (state.mocks.has(prop)) {
                return state.mocks.get(prop);
            }

            return Reflect.get(target, prop, receiver);
        },
        has(_target, prop) {
            return prop === '__isMockProxy__' || prop === '__MockMap__' || Reflect.has(target, prop);
        }
    };

    return new Proxy({}, handler);
}

/**
 * Spies on a property that an object exposes only through the `get` trap of a proxy.
 *
 * @typeParam T - The type of the object
 * @typeParam K - The key of the property
 *
 * @param target - The object that exposes the property, reachable from the global object
 * @param prop - The name of the property
 * @returns The {@link MockState} that the property now returns
 *
 * @throws Error - When no object under the global object holds the target
 *
 * @remarks
 * The target cannot take a new property, so the spy goes on a mock proxy instead.
 * It searches the global object for the property that holds the target,
 * replaces the target there with a proxy from {@link createMockProxy},
 * and registers the mock in the `mocks` map of that proxy.
 * Code that reads the target through the global object then gets the mock for `prop`,
 * while a reference to the original target taken earlier does not see it.
 * The mock calls the original value of the property, and `mockRestore` removes it from the map.
 *
 * @example
 * ```ts
 * globalThis.api = new Proxy({}, { get: () => () => 'data' });
 * const spy = spyOnProxyGet(api, 'getData');
 *
 * api.getData();  // 'data'
 * spy.mock.calls; // [ [] ]
 * ```
 *
 * @since 1.2.2
 */

export function spyOnProxyGet<T extends Record<string | symbol, unknown>, K extends keyof T>(target: T, prop: K): MockState {
    const found = deepSearchObject(globalThis, target);
    if (!found) {
        throw new Error('xJet.spyOn item is not part of any global object');
    }

    if (!isMockProxy(target)) {
        const { parent, key } = getOwnProperty(found.parent, found.key);
        const method = Reflect.get(parent, key);

        Reflect.set(parent, key, createMockProxy(method as object));
        target = Reflect.get(parent, key) as T;
    }

    const proxy = target as MockProxyInterface;
    const mockState = new MockState(<FunctionType> target[prop], () => {
        proxy.__MockMap__?.mocks.delete(prop);
    }, 'xJet.spyOn(Proxy#get)');

    proxy.__MockMap__?.mocks.set(prop, mockState);

    return mockState;
}

/**
 * Spies on a method or a property of an object, the `xJet.spyOn` of a spec.
 *
 * @typeParam T - The type of the object
 * @typeParam K - The key of the method or property
 *
 * @param target - The object that holds the method or property
 * @param key - The name of the method or property
 * @returns The mock that now stands in for the method, or that serves the property
 *
 * @remarks
 * The spy calls the original by default, so it records calls without changing behavior.
 * A method gives a mock callable like the method.
 * A property gives a mock of a getter that returns its value.
 *
 * @example
 * ```ts
 * const user = { getName: (prefix: string) => `${ prefix } John` };
 * const spy = xJet.spyOn(user, 'getName');
 *
 * user.getName('Mr.'); // 'Mr. John'
 * spy.mock.calls;      // [ [ 'Mr.' ] ]
 * ```
 *
 * @since 1.0.0
 */

export function spyOnImplementation<T extends object, K extends keyof T>(target: T, key: K):
    SpyOfType<T, K>;

/**
 * Replaces the getter of a property with a mock, as Jest's `spyOn(object, key, 'get')` does.
 *
 * @typeParam T - The object
 * @typeParam K - The key of the property
 * @param target - The object that has the property, on itself or on its prototype chain
 * @param key - The key of the property
 * @param access - `get`, to spy on the getter
 * @returns The mock, which runs the original getter until it is given another implementation
 *
 * @throws ExecutionError - When the property has no getter
 *
 * @remarks
 * Only the getter changes, so a setter of the property keeps working.
 *
 * @example
 * ```ts
 * xJet.spyOn(process.stdout, 'columns', 'get').mockReturnValue(120);
 * process.stdout.columns; // 120
 * ```
 *
 * @since 2.0.0
 */

export function spyOnImplementation<T extends object, K extends keyof T>(target: T, key: K, access: 'get'): MockState<() => T[K]>;

/**
 * Replaces the setter of a property with a mock, as Jest's `spyOn(object, key, 'set')` does.
 *
 * @typeParam T - The object
 * @typeParam K - The key of the property
 * @param target - The object that has the property, on itself or on its prototype chain
 * @param key - The key of the property
 * @param access - `set`, to spy on the setter
 * @returns The mock, which runs the original setter until it is given another implementation
 *
 * @throws ExecutionError - When the property has no setter
 *
 * @remarks
 * Only the setter changes, so a getter of the property keeps working.
 *
 * @example
 * ```ts
 * const setter = xJet.spyOn(element, 'value', 'set');
 * element.value = 'a';
 * setter.mock.calls; // [ [ 'a' ] ]
 * ```
 *
 * @since 2.0.0
 */

export function spyOnImplementation<T extends object, K extends keyof T>(target: T, key: K, access: 'set'): MockState<(value: T[K]) => void>;

/**
 * Spies on a method or a property of an object, replacing it in place with a mock.
 *
 * @typeParam T - The type of the object
 * @typeParam K - The key of the method or property
 *
 * @param target - The object that holds the method or property
 * @param prop - The name of the method or property
 * @returns The {@link MockState} that now stands in for the method or serves the property
 *
 * @throws ExecutionError - When the target is not an object or a function, the key is `null`,
 * or the property is missing from the target and its prototype chain
 * @throws Error - When the property holds a falsy value, or the target is a proxy that no global object holds
 *
 * @remarks
 * A property that is already a mock comes back as it is.
 * A property that exists only through the `get` trap of a proxy goes to {@link spyOnProxyGet}.
 * Otherwise {@link getOwnProperty} finds the object to write to, past the `__toESM` getters.
 *
 * - **Value or getter** - {@link mockDescriptorProperty} turns the property into a getter that the mock serves
 * - **Class** - a prototype that is not writable makes the mock construct the original with `new`
 * - **Function** - the mock calls the original and keeps its `this` value
 *
 * The mock is named `xJet.spyOn(<name>)` after the function, and `mockRestore` writes the original back to the target.
 *
 * @example
 * ```ts
 * const user = { getName: () => 'John' };
 * const spy = xJet.spyOn(user, 'getName');
 *
 * spy.mockReturnValue('Jane');
 * user.getName(); // 'Jane'
 * ```
 *
 * @since 1.0.0
 */

export function spyOnImplementation<T extends Record<string | symbol, unknown>, K extends keyof T>(target: T, prop: K, access?: 'get' | 'set'): MockState {
    if (target == null || (typeof target !== 'object' && typeof target !== 'function'))
        throw new ExecutionError('Target must be an object or function');

    if (access) return spyOnAccessor(target, prop, access);

    if (prop === null)
        throw new ExecutionError('Spied property/method key is required');

    let method = <MockState & T[K]> Reflect.get(target, prop);
    if(method?.xJetMock) return method;

    if (isProxyProperty(target, prop))
        return spyOnProxyGet(target, <string> prop);

    const { parent, key } = getOwnProperty(target, <string> prop);
    if (!(key in parent))
        throw new ExecutionError(`Property/method '${ String(key) }' does not exist on target`);

    method = <MockState & T[K]> Reflect.get(parent, prop);
    if (!method) throw new Error(`Property '${ String(key) }' does not exist in the provided object`);
    const descriptor = Object.getOwnPropertyDescriptor(parent, key);

    if (typeof method !== 'function' || descriptor?.get)
        return mockDescriptorProperty(parent, key);

    let fn: FunctionLikeType = method as FunctionLikeType;
    const protoDesc = Object.getOwnPropertyDescriptor(fn, 'prototype');

    if (fn.prototype && protoDesc && !protoDesc.writable) {
        fn = (...args: unknown[]): unknown =>
            new (method as ConstructorLikeType<unknown, unknown[]>)(...args);
    }

    const mockState = new MockState(fn, () => {
        Reflect.set(parent, key, method);
    }, `xJet.spyOn(${ String(method.name) })`);
    Reflect.set(parent, key, mockState);

    return mockState;
}

/**
 * Replaces the getter or the setter of a property with a mock.
 *
 * @param target - The object that has the property, on itself or on its prototype chain
 * @param key - The key of the property
 * @param access - Which accessor to replace
 * @returns The mock, which runs the original accessor until it is given another implementation
 *
 * @throws ExecutionError - When the property has no such accessor
 *
 * @remarks
 * The accessor is looked up along the prototype chain, as a class getter sits on the prototype,
 * and the replacement is defined on the target itself, so other instances keep the original.
 * Restoring puts back the own property of the target when it had one, and removes the replacement when it had none.
 *
 * @since 2.0.0
 */

function spyOnAccessor(target: object, key: PropertyKey, access: 'get' | 'set'): MockState {
    let descriptor: PropertyDescriptor | undefined;
    for (let owner: object | null = target; owner && !descriptor; owner = Object.getPrototypeOf(owner)) {
        descriptor = Object.getOwnPropertyDescriptor(owner, key);
    }

    const original = descriptor?.[access];
    if (!original) throw new ExecutionError(`Property '${ String(key) }' has no ${ access }ter to spy on`);

    const own = Object.getOwnPropertyDescriptor(target, key);
    const mock = new MockState(original, () => {
        if (own) Object.defineProperty(target, key, own);
        else Reflect.deleteProperty(target, key);
    }, `xJet.spyOn(${ String(key) }, '${ access }')`);

    Object.defineProperty(target, key, {
        ...descriptor,
        configurable: true,
        [access]: function (this: unknown, ...args: Array<unknown>): unknown {
            return Reflect.apply(mock, this, args);
        }
    });

    return mock;
}
