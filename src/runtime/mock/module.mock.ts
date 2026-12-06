/**
 * The factory of a module mock, which receives the real module and returns the replacement.
 *
 * @template T - The module exports
 *
 * @since 2.0.0
 */

export type ModuleFactoryType<T = Record<string, unknown>> = (actual: T) => Partial<T> | Record<string, unknown>;

/**
 * The registered module mocks by id, with their result once built.
 *
 * @since 2.0.0
 */

const registry = new Map<string, { factory: ModuleFactoryType<never>; value?: unknown; built: boolean }>();

/**
 * Replaces a module, by the id that the spec imports it with, for the whole suite.
 *
 * @param id - The module id, exactly as the spec writes it, such as `'./config'` or `'fs'`
 * @param factory - Builds the replacement from the real module
 *
 * @remarks
 * xJet finds `xJet.mock('<id>', ...)` calls in the spec when it builds the suite,
 * and every import of that module, from the spec or from the code under test, reads the replacement.
 * The factory runs once, the first time an export is read, so it may use variables declared above it.
 * Exports that the factory leaves out read as `undefined`; spread `actual` to keep them.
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
    registry.set(id, { factory: <ModuleFactoryType<never>> factory, built: false });
}

/**
 * Builds the stub that stands in for a mocked module; the build plugin calls it from the stub module.
 *
 * @param id - The module id
 * @param actual - The real module
 * @returns An object with one getter per export of the real module, reading from the replacement once it exists
 *
 * @since 2.0.0
 */

export function moduleStub(id: string, actual: unknown): unknown {
    const current = (): Record<PropertyKey, unknown> => {
        const entry = registry.get(id);
        if (!entry) return <Record<PropertyKey, unknown>> actual;
        if (!entry.built) {
            entry.value = entry.factory(<never> actual);
            entry.built = true;
        }

        return <Record<PropertyKey, unknown>> entry.value;
    };

    if (typeof actual === 'function') {
        return function (this: unknown, ...args: Array<unknown>): unknown {
            const target = registry.has(id) ? current().default ?? current() : actual;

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
