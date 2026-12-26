/**
 * The internal state of a mock proxy.
 *
 * @remarks
 * {@link createMockProxy} creates one state for each proxy and exposes it as `__MockMap__`.
 * The proxy hands every read to `customGetter` when one is set.
 * Without it, a property with an entry in `mocks` returns that entry, and any other property reads the target.
 *
 * @example
 * ```ts
 * const state: MockProxyStateInterface = { mocks: new Map(), customGetter: null };
 * state.mocks.set('getUser', mockFn);
 * ```
 *
 * @see createMockProxy
 * @since 1.2.2
 */

export interface MockProxyStateInterface {
    /**
     * The mocks that replace properties of the target, keyed by property name.
     *
     * @remarks
     * A property with an entry here returns the mock instead of the value of the target,
     * unless `customGetter` is set, which takes precedence over this map.
     *
     * @example
     * ```ts
     * state.mocks.get('getUser'); // mockFn
     * ```
     *
     * @since 1.2.2
     */

    mocks: Map<PropertyKey, unknown>;

    /**
     * The getter that serves every property read, or `null` to use `mocks` and the target.
     *
     * @remarks
     * The proxy calls it with the target, the property, and the receiver, and returns whatever it returns.
     * Only the two reserved properties `__isMockProxy__` and `__MockMap__` bypass it.
     *
     * @example
     * ```ts
     * state.customGetter = (target, prop) => (prop === 'name' ? 'mocked' : Reflect.get(target, prop));
     * ```
     *
     * @since 1.2.2
     */

    customGetter: ((target: object, prop: PropertyKey, receiver: unknown) => unknown) | null;
}

/**
 * The mock proxy that {@link createMockProxy} returns.
 *
 * @remarks
 * The `get` trap of the proxy answers two reserved properties itself and passes every other read through its state.
 * The proxy has no `has` trap, so the `in` operator does not see the reserved properties.
 *
 * @example
 * ```ts
 * const proxy: MockProxyInterface = createMockProxy({ name: 'user' });
 * proxy.__isMockProxy__; // true
 * ```
 *
 * @see createMockProxy
 * @since 1.2.2
 */

export interface MockProxyInterface extends Record<PropertyKey, unknown> {
    /**
     * The flag that marks the object as a mock proxy.
     *
     * @example
     * ```ts
     * proxy.__isMockProxy__; // true
     * ```
     *
     * @since 1.2.2
     */

    readonly __isMockProxy__?: true;

    /**
     * The internal state of the proxy, with its mocks and its custom getter.
     *
     * @example
     * ```ts
     * proxy.__MockMap__?.mocks.size; // 0
     * ```
     *
     * @see MockProxyStateInterface
     * @since 1.2.2
     */

    readonly __MockMap__?: MockProxyStateInterface;
}
