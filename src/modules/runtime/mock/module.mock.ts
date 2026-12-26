/**
 * The factory of a module mock, which receives the real module and returns the replacement.
 *
 * @typeParam T - The module exports
 *
 * @remarks
 * The result may be partial, and exports that it leaves out read as `undefined`.
 *
 * @example
 * ```ts
 * const factory: ModuleFactoryType<typeof fs> = actual => ({ ...actual, existsSync: () => true });
 * ```
 *
 * @since 2.0.0
 */

export type ModuleFactoryType<T = Record<string, unknown>> = (actual: T) => Partial<T> | Record<string, unknown>;

/**
 * The registered module mocks by id, with their result once built, created on first use.
 *
 * @see registry
 * @since 2.0.0
 */

let mocks: Map<string, { factory: ModuleFactoryType<never>; value?: unknown; built: boolean }> | undefined;

/**
 * Returns the registered module mocks, creating the map on first use, so importing this file runs nothing.
 *
 * @returns The mocks by id
 *
 * @remarks
 * Every function here reads the mocks through this, never through the variable.
 *
 * @since 2.0.0
 */

function registry(): Map<string, { factory: ModuleFactoryType<never>; value?: unknown; built: boolean }> {
    return mocks ??= new Map();
}

/**
 * Replaces a module, by the id that the spec imports it with, for the whole suite.
 *
 * @typeParam T - The module exports
 *
 * @param id - The module id, exactly as the spec writes it, such as `'./config'` or `'fs'`
 * @param factory - Builds the replacement from the real module
 *
 * @remarks
 * xJet finds `xJet.mock('<id>', ...)` calls in the spec when it builds the suite,
 * and every import of that module, from the spec or from the code under test, reads the replacement.
 * The factory runs once, the first time an export is read, so it may use variables declared above it.
 * Exports that the factory leaves out read as `undefined`, so spread `actual` to keep them.
 * The real module still loads, since its export names shape the replacement.
 *
 * @example
 * ```ts
 * import { readFileSync } from 'fs';
 *
 * xJet.mock('fs', actual => ({ ...actual, readFileSync: xJet.fn(() => 'stubbed') }));
 *
 * test('reads the stub', () => {
 *     expect(readFileSync('any')).toBe('stubbed');
 * });
 * ```
 *
 * @since 2.0.0
 */

export function mockModule<T = Record<string, unknown>>(id: string, factory: ModuleFactoryType<T>): void {
    registry().set(id, { factory: <ModuleFactoryType<never>> factory, built: false });
}

/**
 * Builds the stub that stands in for a mocked module.
 *
 * @param id - The module id
 * @param actual - The real module
 * @returns A function for a module that is a function, otherwise an object with one getter for each export
 *
 * @remarks
 * The mock plugin routes every import of a mocked module through this, as the global `__xJetModule`.
 * Each getter reads the replacement while a mock for `id` exists, and the real module when none does.
 * The factory runs on the first read, never when the stub is built.
 * A module that is a function becomes a function that calls the `default` export of the replacement,
 * or the replacement itself when it has none.
 * The `__esModule` marker is copied as a plain `true`, so interop helpers keep treating the stub as ESM.
 *
 * @example
 * ```ts
 * xJet.mock('fs', actual => ({ ...actual, existsSync: () => true }));
 * moduleStub('fs', fs).existsSync('missing'); // true
 * ```
 *
 * @since 2.0.0
 */

export function moduleStub(id: string, actual: unknown): unknown {
    const current = (): Record<PropertyKey, unknown> => {
        const entry = registry().get(id);
        if (!entry) return <Record<PropertyKey, unknown>> actual;
        if (!entry.built) {
            entry.value = entry.factory(<never> actual);
            entry.built = true;
        }

        return <Record<PropertyKey, unknown>> entry.value;
    };

    if (typeof actual === 'function') {
        return function (this: unknown, ...args: Array<unknown>): unknown {
            const target = registry().has(id) ? current().default ?? current() : actual;

            return Reflect.apply(<(...args: Array<unknown>) => unknown> target, this, args);
        };
    }

    const stub: Record<PropertyKey, unknown> = {};
    for (const key of Reflect.ownKeys(Object(actual))) {
        if (key === '__esModule') Object.defineProperty(stub, key, { value: true });
        else Object.defineProperty(stub, key, { enumerable: true, get: () => current()[key] });
    }

    return stub;
}
