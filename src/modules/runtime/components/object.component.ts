/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { DeepSearchInterface } from '@runtime/components/interfaces/object.interface';

/**
 * Searches an object and its nested properties for a value, depth-first.
 *
 * @param target - The object to search
 * @param element - The value to find, compared with `Object.is`
 * @param key - The key to check first on each object, or with a `null` element the key to find
 * @param maxDepth - The deepest level of nesting to search, `3` by default
 * @returns The parent and the key of the first match, or `null` when nothing matches
 *
 * @remarks
 * Each object is checked in three steps.
 * With a `null` element and a `key`, any object that has the key matches.
 * With a `key`, an object whose value under that key is the element matches.
 * Otherwise, each own enumerable property whose value is the element matches,
 * and each property that holds an object or a function is searched in turn.
 *
 * A set of visited objects stops circular references, and `maxDepth` bounds the recursion.
 * The mocking functions use it to find the object that holds a function on the global object.
 *
 * @example
 * ```ts
 * const obj = { a: 1, b: { c: 'test', d: [ 1, 2, { e: 'target' } ] } };
 *
 * deepSearchObject(obj, 'target');  // { parent: { e: 'target' }, key: 'e' }
 * deepSearchObject(obj, null, 'c'); // { parent: { c: 'test', d: [ ... ] }, key: 'c' }
 * deepSearchObject(obj, 'missing'); // null
 * ```
 *
 * @see DeepSearchInterface
 * @since 1.0.0
 */

export function deepSearchObject(
    target: Record<string | symbol, unknown>, element: unknown, key?: string | symbol, maxDepth: number = 3
): DeepSearchInterface | null {
    const visited = new WeakSet<object>();

    function search(current: Record<string | symbol, unknown>, depth: number): DeepSearchInterface | null {
        if (depth > maxDepth || current == null) return null;
        if (typeof current !== 'object' && typeof current !== 'function') return null;
        if (visited.has(current)) return null;
        visited.add(current);

        if (element === null && key && key in current)
            return { parent: current, key };

        if (key && key in current && Object.is(current[key], element))
            return { parent: current, key };

        for (const [ prop, value ] of Object.entries(current)) {
            if (Object.is(value, element)) return { parent: current, key: prop };
            if (value && (typeof value === 'object' || typeof value === 'function')) {
                const found = search(value as Record<string | symbol, unknown>, depth + 1);
                if (found) return found;
            }
        }

        return null;
    }

    return search(target, 0);
}

/**
 * Resolves the object that really holds a property, past the getters of an esbuild `__toESM` wrapper.
 *
 * @param parent - The object that exposes the property
 * @param key - The property name or symbol
 * @returns The parent and the key to write a replacement to
 *
 * @remarks
 * When esbuild imports a CommonJS module such as `fs` as ESM,
 * it exposes each export through a getter that is not configurable, so a mock cannot replace it.
 * When the property is such a getter and the `default` export holds the same value under the same key,
 * this returns the `default` export as the parent.
 * In every other case it returns the parent and the key unchanged.
 *
 * @example
 * ```ts
 * import * as fs from 'fs';
 *
 * const { parent, key } = getOwnProperty(fs, 'readFileSync'); // parent is the default export of fs
 * parent[key] = mockFn;
 * ```
 *
 * @see DeepSearchInterface
 * @since 1.2.2
 */

export function getOwnProperty(parent: Record<string | symbol, unknown>, key: string | symbol): DeepSearchInterface {
    const method = Reflect.get(parent, key);
    const descriptor = Object.getOwnPropertyDescriptor(parent, key);

    if (descriptor?.get && !descriptor.configurable) {
        if ('default' in parent && Reflect.get(<object> parent.default, key) === method) {
            return { parent: <Record<string, unknown>> parent.default, key };
        }
    }

    return { parent, key };
}
