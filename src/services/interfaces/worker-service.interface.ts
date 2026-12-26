/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { RuntimeOptionsInterface } from '@runtime/interfaces/suite.interface';

/**
 * What the main process hands a worker to run one suite.
 *
 * @remarks
 * {@link runInWorker} builds it as the `workerData` of the thread, and {@link runWorker} reads it on the other side.
 * The bundle travels as text, so the worker never reads the spec or its build from disk.
 *
 * @example
 * ```ts
 * const data: WorkerDataInterface = { options, path: '/app/src/a.spec.ts', code, format: 'cjs' };
 * new Worker(new URL('worker.js', import.meta.url), { workerData: data }); // runs the suite
 * ```
 *
 * @since 2.0.0
 */

export interface WorkerDataInterface {
    /**
     * The runtime options of the suite, where `file` is the filename that the bundle runs under.
     *
     * @example
     * ```ts
     * data.options; // { suite: 1, timeout: 5000, file: '/app/src/a.spec.ts', offset: 0 }
     * ```
     *
     * @since 2.0.0
     */

    options: RuntimeOptionsInterface;

    /**
     * The absolute path of the spec.
     *
     * @example
     * ```ts
     * data.path; // '/app/src/a.spec.ts'
     * ```
     *
     * @since 2.0.0
     */

    path: string;

    /**
     * The bundled spec.
     *
     * @example
     * ```ts
     * data.code; // the script that buildSpecs gave for the spec
     * ```
     *
     * @since 2.0.0
     */

    code: string;

    /**
     * The module format of the bundle, which decides how the worker loads it.
     *
     * @example
     * ```ts
     * data.format; // 'cjs'
     * ```
     *
     * @since 2.0.0
     */

    format: 'cjs' | 'esm';
}
