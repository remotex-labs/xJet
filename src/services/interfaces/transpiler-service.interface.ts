/**
 * One spec, bundled into a script that runs on its own.
 *
 * @remarks
 * {@link buildSpecs} builds it in memory, so nothing of it is written to disk.
 * A spec that does not build keeps its path and carries the error instead of a script,
 * so the run reports it as a failed suite and goes on with the others.
 *
 * @example
 * ```ts
 * const [ spec ] = await buildSpecs([ '/app/src/a.spec.ts' ], config.build);
 * spec.inputs; // [ '/app/src/a.spec.ts', '/app/src/parser.ts' ]
 * ```
 *
 * @since 2.0.0
 */

export interface BuiltSpecInterface {
    /**
     * The absolute path of the spec.
     *
     * @example
     * ```ts
     * spec.path; // '/app/src/a.spec.ts'
     * ```
     *
     * @since 2.0.0
     */

    path: string;

    /**
     * The bundled script, empty when the build failed.
     *
     * @example
     * ```ts
     * spec.code; // the script, or '' when the build failed
     * ```
     *
     * @since 2.0.0
     */

    code: string;

    /**
     * The source map of the script, as JSON, empty when the build failed.
     *
     * @example
     * ```ts
     * spec.map; // '{"version":3,"sources":[...]}'
     * ```
     *
     * @since 2.0.0
     */

    map: string;

    /**
     * The absolute paths of the files that the bundle holds, the spec itself included.
     *
     * @remarks
     * They come from the metafile of the build.
     * Watch mode reruns a spec when one of them changes.
     * A spec that does not build lists only itself.
     *
     * @example
     * ```ts
     * spec.inputs; // [ '/app/src/a.spec.ts', '/app/src/parser.ts' ]
     * ```
     *
     * @since 2.0.0
     */

    inputs: Array<string>;

    /**
     * The esbuild failure of this spec, absent when it built.
     *
     * @example
     * ```ts
     * spec.error; // undefined
     * ```
     *
     * @since 2.0.0
     */

    error?: Error;
}
