/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface } from '@events/interfaces/events.interface';
import type { BuildFailure, BuildOptions, Message, Metafile, Plugin } from 'esbuild';

/**
 * Imports
 */

import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

/**
 * A spec file after the build.
 *
 * @since 2.0.0
 */

export interface BuiltSuiteInterface {
    /**
     * The absolute path of the spec source.
     *
     * @since 2.0.0
     */

    source: string;

    /**
     * The absolute path of the bundled script in the cache.
     *
     * @since 2.0.0
     */

    script: string;

    /**
     * The absolute paths of every file bundled into the script, for watch mode.
     *
     * @since 2.0.0
     */

    inputs: Array<string>;

    /**
     * The build error, when the spec could not be bundled.
     *
     * @since 2.0.0
     */

    error?: ErrorPayloadInterface;
}

/**
 * What the cache keeps next to each bundled script.
 *
 * @since 2.0.0
 */

interface CacheEntryInterface {
    key: string;
    inputs: Record<string, number>;
}

/**
 * Builds the options that xJet passes to esbuild for the suites.
 *
 * @param user - The `build` options of the configuration
 * @param outdir - The folder that receives the scripts
 * @returns The esbuild options
 *
 * @remarks
 * Every user option passes through, and xJet sets the few that the runner depends on:
 * one CommonJS bundle per spec, written to disk with an external source map and a metafile.
 * `import.meta` is mapped onto the CommonJS variables that the worker defines.
 *
 * @since 2.0.0
 */

function buildOptions(user: BuildOptions, outdir: string): BuildOptions {
    return {
        sourcesContent: true,
        ...user,
        outdir,
        bundle: true,
        write: true,
        format: 'cjs',
        metafile: true,
        logLevel: 'silent',
        sourcemap: 'external',
        splitting: false,
        define: {
            'import.meta.url': '__xJetUrl',
            'import.meta.dirname': '__dirname',
            'import.meta.filename': '__filename',
            ...user.define
        }
    };
}

/**
 * Converts an esbuild message into an error payload.
 *
 * @param messages - The esbuild errors
 * @returns The payload, with one line per error and its location
 *
 * @since 2.0.0
 */

function toBuildError(messages: Array<Message>): ErrorPayloadInterface {
    const lines = messages.map(({ text, location }) =>
        location ? `${ location.file }:${ location.line }:${ location.column + 1 }: ${ text }\n    ${ location.lineText }` : text
    );

    return { name: 'BuildError', message: lines.join('\n') };
}

/**
 * Builds the spec files into runnable scripts, reusing the cache for unchanged ones.
 *
 * @param specs - The absolute paths of the spec files
 * @param user - The `build` options of the configuration
 * @param cacheDir - The cache folder, such as `node_modules/.cache/xjet`
 * @returns The built suites, in the order of `specs`
 *
 * @remarks
 * A script is reused when the build options are the same and no file it bundles changed since,
 * judged by modification time, so a rerun only rebuilds what changed.
 * The stale specs build in one esbuild call; when that call fails, they build one at a time,
 * so a syntax error fails only the spec that contains it.
 * A spec that mocks modules by id builds on its own, so its mocks never reach another spec's bundle.
 *
 * @since 2.0.0
 */

export async function buildSuites(specs: Array<string>, user: BuildOptions, cacheDir: string): Promise<Array<BuiltSuiteInterface>> {
    const outdir = join(cacheDir, 'suites');
    const options = buildOptions(user, outdir);
    const key = createHash('sha1').update(`${ __VERSION }\0${ JSON.stringify(user) }\0${ user.plugins?.map(plugin => plugin.name) }`).digest('hex');
    mkdirSync(outdir, { recursive: true });

    const suites = specs.map(source => {
        const id = createHash('sha1').update(source).digest('hex').slice(0, 16);

        return {
            id,
            source,
            script: join(outdir, `${ id }.js`),
            meta: join(outdir, `${ id }.json`),
            inputs: <Array<string>> [],
            error: <ErrorPayloadInterface | undefined> undefined
        };
    });

    const stale = suites.filter(suite => {
        const entry = readEntry(suite.meta);
        if (entry?.key !== key) return true;
        suite.inputs = Object.keys(entry.inputs);

        return suite.inputs.some(input => statSync(input, { throwIfNoEntry: false })?.mtimeMs !== entry.inputs[input]);
    });

    const record = (metafile: Metafile | undefined, group: typeof stale): void => {
        const cwd = options.absWorkingDir ?? process.cwd();
        for (const suite of group) {
            const output = metafile?.outputs[Object.keys(metafile.outputs).find(out => resolve(cwd, out) === suite.script) ?? ''];
            if (!output) continue;

            const inputs: Record<string, number> = {};
            for (const input of Object.keys(output.inputs)) {
                const path = resolve(cwd, input);
                const mtime = statSync(path, { throwIfNoEntry: false })?.mtimeMs;
                if (mtime !== undefined) inputs[path] = mtime;
            }

            suite.inputs = Object.keys(inputs);
            writeFileSync(suite.meta, JSON.stringify(<CacheEntryInterface> { key, inputs }));
        }
    };

    const run = async (group: typeof stale, mocks: Array<string> = []): Promise<Metafile | undefined> => {
        const plugins = mocks.length ? [ mockPlugin(group[0].source, mocks), ...options.plugins ?? [] ] : options.plugins;

        return (await build({ ...options, plugins, entryPoints: Object.fromEntries(group.map(suite => [ suite.id, suite.source ])) })).metafile;
    };

    const single = async (suite: typeof stale[number]): Promise<void> => {
        try {
            record(await run([ suite ], mockedModules(suite.source)), [ suite ]);
        } catch (error) {
            suite.error = toBuildError((<BuildFailure> error).errors ?? [{ text: String(error) }]);
            suite.inputs = [ suite.source ];
        }
    };

    const plain = stale.filter(suite => mockedModules(suite.source).length === 0);
    const mocking = stale.filter(suite => !plain.includes(suite));

    try {
        if (plain.length) record(await run(plain), plain);
    } catch {
        await Promise.all(plain.map(single));
    }

    await Promise.all(mocking.map(single));

    return suites.map(({ source, script, inputs, error }) => ({ source, script, inputs, error }));
}

/**
 * Finds the modules that a spec mocks by id, such as `xJet.mock('./config', factory)`.
 *
 * @param spec - The absolute path of the spec
 * @returns The module ids, as written in the spec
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
 * The stub requires the real module and hands it to `__xJetModule`, which the worker defines;
 * the real module is reached through a `?xjet-actual` suffix that this plugin resolves without the swap.
 *
 * @since 2.0.0
 */

function mockPlugin(spec: string, ids: Array<string>): Plugin {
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

/**
 * Reads the cache entry of a script.
 *
 * @param path - The path of the entry
 * @returns The entry, or `undefined` when it is missing or unreadable
 *
 * @since 2.0.0
 */

function readEntry(path: string): CacheEntryInterface | undefined {
    try {
        return <CacheEntryInterface> JSON.parse(readFileSync(path, 'utf8'));
    } catch {
        return undefined;
    }
}
