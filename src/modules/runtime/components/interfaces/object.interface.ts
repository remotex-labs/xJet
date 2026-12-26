/**
 * The location of a value that an object search found, as its parent object and its key.
 *
 * @remarks
 * A search returns the parent and the key rather than the value itself,
 * so the caller can read the value and also replace it in place.
 * The mocking functions rely on that to swap a function for a mock on the object that holds it.
 *
 * @example
 * ```ts
 * const result: DeepSearchInterface = { parent: { id: 123, name: 'example' }, key: 'name' };
 * const { parent, key } = result;
 *
 * parent[key]; // 'example'
 * ```
 *
 * @since 1.2.2
 */

export interface DeepSearchInterface {
    /**
     * The property key under which the parent holds the value.
     *
     * @example
     * ```ts
     * result.key; // 'name'
     * ```
     *
     * @since 1.2.2
     */

    key: string | symbol;

    /**
     * The object that holds the value.
     *
     * @example
     * ```ts
     * result.parent; // { id: 123, name: 'example' }
     * ```
     *
     * @since 1.2.2
     */

    parent: Record<string | symbol, unknown>;
}
