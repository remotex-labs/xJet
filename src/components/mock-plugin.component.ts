/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Plugin } from 'esbuild';

/**
 * Imports
 */

import { dirname } from 'path';
import { readFileSync } from 'fs';

/**
 * Finds the modules that a spec mocks by id, such as `xJet.mock('./config', factory)`.
 *
 * @param spec - The absolute path of the spec
 * @returns The module ids, as written in the spec
 *
 * @remarks
 * It reads the source text of the spec and matches each call whose first argument is a string literal,
 * so a mock of a binding, such as `xJet.mock(readFileSync)`, is not a module mock.
 * An id that the spec mocks twice is listed once.
 *
 * @example
 * ```ts
 * mockedModules('/app/src/a.spec.ts'); // [ './config', 'fs' ]
 * ```
 *
 * @since 2.0.0
 */

export function mockedModules(spec: string): Array<string> {
    const ids = new Set<string>();
    for (const match of readFileSync(spec, 'utf8').matchAll(/xJet\.mock\(\s*(['"`])([^'"`\n]+)\1/g)) ids.add(match[2]);

    return [ ...ids ];
}

/**
 * Creates the esbuild plugin that swaps mocked modules for stubs.
 *
 * @param spec - The absolute path of the spec
 * @param ids - The module ids that the spec mocks
 * @returns The plugin
 *
 * @remarks
 * Each id resolves from the spec's folder once, and every import that resolves to the same module,
 * from any file of the bundle, external packages and Node.js built-in modules included, loads a stub instead.
 * The stub requires the real module and hands it to `__xJetModule`, which the runtime puts on the global.
 * The stub reaches the real module through a `?xjet-actual` suffix, which this plugin resolves without the swap.
 * An import that does not resolve is left to esbuild, so an optional `require` inside a `try` still builds.
 *
 * @example
 * ```ts
 * await build({ entryPoints: [ spec ], bundle: true, plugins: [ mockPlugin(spec, [ './config' ]) ] });
 * // every import of ./config in the bundle now loads the stub
 * ```
 *
 * @since 2.0.0
 */

export function mockPlugin(spec: string, ids: Array<string>): Plugin {
    const ACTUAL = '?xjet-actual';
    const skip = Symbol('xjet-mock');

    return {
        name: 'xjet-mock',
        setup(build): void {
            const targets = new Map<string, string>();

            build.onStart(async () => {
                for (const id of ids) {
                    const result = await build.resolve(id, { resolveDir: dirname(spec), kind: 'import-statement', pluginData: skip });
                    if (!result.errors.length) targets.set(result.path, id);
                }
            });

            build.onResolve({ filter: /.*/ }, async args => {
                if (args.pluginData === skip) return undefined;
                const actual = args.path.endsWith(ACTUAL);
                const path = actual ? args.path.slice(0, -ACTUAL.length) : args.path;
                const result = await build.resolve(path, { resolveDir: args.resolveDir, kind: args.kind, importer: args.importer, pluginData: skip });
                // Leave a failed resolve to esbuild, which lets an optional require inside a try pass
                if (result.errors.length) return undefined;

                const id = targets.get(result.path);
                if (!actual && id !== undefined) return { path: result.path, namespace: 'xjet-mock', pluginData: id };

                return { path: result.path, external: result.external, namespace: result.namespace, sideEffects: result.sideEffects };
            });

            build.onLoad({ filter: /.*/, namespace: 'xjet-mock' }, args => ({
                resolveDir: dirname(spec),
                contents: `module.exports = __xJetModule(${ JSON.stringify(args.pluginData) }, require(${ JSON.stringify(args.path + ACTUAL) }));`
            }));
        }
    };
}
