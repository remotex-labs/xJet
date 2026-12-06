/**
 * The functions that undo each stub, newest last.
 *
 * @since 2.0.0
 */

const restores: Array<() => void> = [];

/**
 * Replaces a global value until the mocks are restored.
 *
 * @param name - The global to replace, such as `NO_COLOR` or `fetch`
 * @param value - The value to install
 * @returns The value, for chaining
 *
 * @remarks
 * The original property descriptor is kept, so a global that did not exist is deleted again on restore.
 * `xJet.restoreAllMocks()` and `xJet.unstubAll()` undo every stub,
 * and so does the `restoreMocks` option between tests.
 *
 * @example
 * ```ts
 * xJet.stubGlobal('NO_COLOR', true);
 * ```
 *
 * @since 2.0.0
 */

export function stubGlobal<T>(name: string, value: T): T {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true, enumerable: true });
    restores.push(() => {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete (<Record<string, unknown>> globalThis)[name];
    });

    return value;
}

/**
 * Sets an environment variable until the mocks are restored.
 *
 * @param key - The variable name
 * @param value - The value, or `undefined` to remove the variable
 *
 * @remarks
 * The previous value is put back on restore, and a variable that did not exist is removed.
 *
 * @example
 * ```ts
 * xJet.stubEnv('CI', 'true');
 * ```
 *
 * @since 2.0.0
 */

export function stubEnv(key: string, value: string | undefined): void {
    const had = Object.hasOwn(process.env, key);
    const previous = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;

    restores.push(() => {
        if (had) process.env[key] = previous;
        else delete process.env[key];
    });
}

/**
 * Undoes every stub, newest first.
 *
 * @since 2.0.0
 */

export function unstubAll(): void {
    while (restores.length) restores.pop()!();
}
