/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Context, ScriptOptions } from 'vm';

/**
 * Imports
 */

import { Script, createContext } from 'vm';

/**
 * Runs code in a VM context that shares the host's globals, as xBuild runs its config file.
 *
 * @param code - The source to compile and run
 * @param sandbox - The values to expose as globals, each shadowing the host value of the same name
 * @param options - The compile options, such as the filename that errors name
 * @param isolateLogs - Whether to keep the console output of the code from reaching the host
 * @returns The completion value of the last expression
 *
 * @throws Error - Whatever the code throws, or a `SyntaxError` when it does not compile
 *
 * @remarks
 * The host's globals are copied into the context, so a value that the code builds, such as a `RegExp`,
 * still passes `instanceof` outside.
 * Each sandbox value is defined rather than assigned,
 * since some copied globals, such as `process`, are accessors whose setters write to the host.
 * `isolateLogs` leaves out the host `console`, so the code logs to the silent console of a fresh context.
 * This isolates the global scope, not the process, so it is meant for trusted code such as a config file.
 *
 * @example
 * ```ts
 * const module = { exports: {} };
 * sandboxExecute('module.exports = 2 + 2', { module }); // 4
 * sandboxExecute('console.log("noisy")', {}, {}, true); // nothing printed
 * ```
 *
 * @since 2.0.0
 */

export function sandboxExecute(code: string, sandbox: Context = {}, options: ScriptOptions = {}, isolateLogs = false): unknown {
    const descriptors: Record<string, PropertyDescriptor> = Object.getOwnPropertyDescriptors(globalThis);
    delete descriptors.globalThis;
    if (isolateLogs) delete descriptors.console;

    const base = Object.defineProperties({}, descriptors);
    for (const [ key, value ] of Object.entries(sandbox)) {
        Object.defineProperty(base, key, { value, writable: true, configurable: true, enumerable: true });
    }

    return new Script(code, options).runInContext(createContext(base), { breakOnSigint: true, displayErrors: false });
}
