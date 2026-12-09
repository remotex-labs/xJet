/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface } from '@interfaces/events.interface';
import type { BuildFailure, BuildOptions, Message, Metafile } from 'esbuild';
import type { BuiltSuiteInterface, CacheEntryInterface } from '@services/interfaces/transpiler-service.interface';

/**
 * Imports
 */

import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { Injectable, inject } from '@remotex-labs/xinject';
import { ConfigurationService } from '@services/configuration.service';
import { CollectorService } from '@coverage/services/collector.service';
import { coveragePlugin } from '@coverage/components/instrument.component';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { mockedModules, mockPlugin } from '@components/mock-plugin.component';

/**
 * Builds the spec files into runnable scripts and keeps them in a cache between runs.
 *
 * @example
 * ```ts
 * const suites = await inject(TranspilerService).build([ '/project/src/a.spec.ts' ]);
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class TranspilerService {
    /**
     * The cache folder of the project, which receives the scripts and the compiled config file.
     *
     * @since 2.0.0
     */

    readonly cacheDir = join(process.cwd(), 'node_modules', '.cache', 'xjet');

    /**
     * The configuration of the run.
     *
     * @since 2.0.0
     */

    private readonly config = inject(ConfigurationService);

    /**
     * Builds the spec files into runnable scripts, reusing the cache for unchanged ones.
     *
     * @param specs - The absolute paths of the spec files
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

    async build(specs: Array<string>): Promise<Array<BuiltSuiteInterface>> {
        const user = this.config.getValue(config => config.build);
        const coverage = this.config.getValue(config => config.coverage);
        const outdir = join(this.cacheDir, 'suites');
        const options = buildOptions(user, outdir, coverage.enabled);
        if (coverage.enabled) options.plugins = [ ...options.plugins ?? [], coveragePlugin(inject(CollectorService).included) ];

        // The covered files change what the bundles hold, so they are part of the key
        const covered = coverage.enabled && JSON.stringify([ coverage.include, coverage.exclude ], (_, value: unknown) => value instanceof RegExp ? String(value) : value);
        const key = createHash('sha1').update(`${ __VERSION }\0${ JSON.stringify(user) }\0${ user.plugins?.map(plugin => plugin.name) }\0${ covered }`).digest('hex');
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
}

/**
 * Builds the options that xJet passes to esbuild for the suites.
 *
 * @param user - The `build` options of the configuration
 * @param outdir - The folder that receives the scripts
 * @param coverage - Whether the run collects coverage, which turns tree shaking off unless the build options set it
 * @returns The esbuild options
 *
 * @remarks
 * Every user option passes through, and xJet sets the few that the runner depends on:
 * one CommonJS bundle per spec, written to disk with an external source map and a metafile.
 * `import.meta` is mapped onto the CommonJS variables that the worker defines.
 *
 * @since 2.0.0
 */

function buildOptions(user: BuildOptions, outdir: string, coverage: boolean = false): BuildOptions {
    return {
        sourcesContent: true,
        // A coverage run keeps the exports that no spec imports, so they count as uncovered, as in Jest
        ...coverage ? { treeShaking: false } : {},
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
