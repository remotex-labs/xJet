/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BuildOptions } from 'esbuild';
import type { BuiltSpecInterface } from '@services/interfaces/transpiler-service.interface';

/**
 * Imports
 */

import { basename, resolve } from 'path';
import { build as esbuild } from 'esbuild';
import { mockedModules, mockPlugin } from '@components/mock-plugin.component';

/**
 * Bundles each spec into a script that runs on its own, in memory.
 *
 * @param specs - The absolute paths of the specs
 * @param build - The esbuild options of the configuration, `config.build`
 * @returns The built specs, in the order of `specs`
 *
 * @remarks
 * Every option of `build` passes through, and `format` is `cjs` unless `build` sets it, so `esm` works too.
 * xJet sets the options that the runner depends on: one bundle per spec, kept in memory, with an external source map.
 * The metafile names the files that each bundle holds, which watch mode reads to find the specs that a change affects.
 * A `cjs` bundle maps `import.meta` onto the CommonJS variables, where `import.meta.url` reads `__xJetUrl`,
 * which the runtime defines.
 * The specs without a module mock build in one esbuild call, and when that call fails, each one builds on its own,
 * so a syntax error fails only the spec that contains it.
 * A spec that fails to build carries its error instead of a script, so the promise does not reject for it.
 * A spec that mocks a module by its id, as `xJet.mock('./config', ...)`, builds on its own with the mock plugin,
 * so its mocks never reach the bundle of another spec.
 *
 * @example
 * ```ts
 * const [ spec ] = await buildSpecs([ '/app/src/a.spec.ts' ], config.build);
 * spec.code;  // the bundled script
 * spec.error; // undefined, or the esbuild failure of the spec
 * ```
 *
 * @see BuiltSpecInterface
 * @since 2.0.0
 */

export async function buildSpecs(specs: Array<string>, build: BuildOptions = {}): Promise<Array<BuiltSpecInterface>> {
    const options: BuildOptions = {
        format: 'cjs',
        ...build,
        write: false,
        bundle: true,
        metafile: true,
        outdir: 'xjet',
        logLevel: 'silent',
        splitting: false,
        sourcemap: 'external'
    };

    if (options.format === 'cjs') options.define = {
        'import.meta.url': '__xJetUrl',
        'import.meta.dirname': '__dirname',
        'import.meta.filename': '__filename',
        ...options.define
    };

    const bundle = async (paths: Array<string>, plugins = options.plugins): Promise<Array<BuiltSpecInterface>> => {
        const { outputFiles, metafile } = await esbuild({ ...options, plugins, entryPoints: paths.map((path, index) => ({ in: path, out: String(index) })) });
        const files = new Map(outputFiles!.map(file => [ basename(file.path), file.text ]));
        const inputs = (index: number): Array<string> => Object.keys(metafile!.outputs[`xjet/${ index }.js`]?.inputs ?? {})
            .filter(input => !input.includes(':'))
            .map(input => resolve(input));

        return paths.map((path, index) => ({ path, code: files.get(`${ index }.js`)!, map: files.get(`${ index }.js.map`)!, inputs: inputs(index) }));
    };

    const alone = (path: string, ids: Array<string> = []): Promise<BuiltSpecInterface> => {
        const plugins = ids.length ? [ mockPlugin(path, ids), ...options.plugins ?? [] ] : options.plugins;

        return bundle([ path ], plugins).then(([ spec ]) => spec, (error: Error) => ({ path, code: '', map: '', inputs: [ path ], error }));
    };

    const mocks = new Map(specs.map(path => [ path, mockedModules(path) ]));
    const plain = specs.filter(path => mocks.get(path)!.length === 0);
    const built = new Map<string, BuiltSpecInterface>();
    const batch = plain.length ? await bundle(plain).catch(() => Promise.all(plain.map(path => alone(path)))) : [];
    for (const spec of [ ...batch, ...await Promise.all(specs.filter(path => !plain.includes(path)).map(path => alone(path, mocks.get(path)))) ]) {
        built.set(spec.path, spec);
    }

    return specs.map(path => built.get(path)!);
}
