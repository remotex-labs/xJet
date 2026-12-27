/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { install } from '@runtime/index';
import type { RuntimeOptionsInterface } from '@runtime/interfaces/suite.interface';
import type { EventType } from '@components/interfaces/protocol-component.interface';
import type { WorkerDataInterface } from '@services/interfaces/worker-service.interface';
import type { BuiltSpecInterface } from '@services/interfaces/transpiler-service.interface';

/**
 * Imports
 */

import { createHash } from 'crypto';
import { pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { constants, runInThisContext } from 'vm';
import { parentPort, Worker } from 'worker_threads';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { decodeEvent } from '@components/protocol.component';
import { inlineSourceMap } from '@components/source-map.component';
import { EventKind, LogLevel } from '@constants/protocol.constant';

/**
 * Returns the filename that a bundle runs under in a worker, which its stack frames name.
 *
 * @param path - The absolute path of the spec
 * @param format - The module format of the bundle
 * @returns The path of the spec for `cjs`, or its file in `node_modules/.cache/xjet` for `esm`
 *
 * @remarks
 * An `esm` bundle has to be imported from a file, and the cache folder sits in the project,
 * so its bare imports resolve from there.
 *
 * @example
 * ```ts
 * scriptFile('/app/src/a.spec.ts', 'cjs'); // '/app/src/a.spec.ts'
 * ```
 *
 * @since 2.0.0
 */

export function scriptFile(path: string, format: 'cjs' | 'esm'): string {
    if (format === 'cjs') return path;

    return join(process.cwd(), 'node_modules', '.cache', 'xjet', `${ createHash('sha1').update(path).digest('hex').slice(0, 16) }.mjs`);
}

/**
 * Runs one built spec in a worker thread, and hands every event to a callback.
 *
 * @param spec - The built spec
 * @param options - The runtime options of the suite, without `file` and `offset`, which this sets
 * @param format - The module format of the bundle
 * @param onEvent - Receives every event, in order
 * @param signal - Stops the worker early, as `bail` does after another suite fails
 * @returns A promise that resolves after the suite ends, and never rejects
 *
 * @remarks
 * The worker ends as soon as `done` arrives, so a timer that a spec left running cannot keep it alive.
 * A worker that crashes or exits before `done` still ends the suite,
 * with a `done` that carries the reason, and the events that came before it stand.
 * A worker that the signal stops sends nothing more.
 * What the spec writes to `process.stdout` or `process.stderr` comes back as a log of the suite,
 * at the info and warn levels, so it prints in the suite's block instead of over the live report.
 *
 * @example
 * ```ts
 * const kinds: Array<EventKind> = [];
 * await runInWorker(spec, { suite: 1, timeout: 5000 }, 'cjs', event => kinds.push(event.kind));
 * kinds; // [ EventKind.Start, EventKind.End, EventKind.Done ] for a spec with one test
 * ```
 *
 * @since 2.0.0
 */

export function runInWorker(
    spec: BuiltSpecInterface, options: Omit<RuntimeOptionsInterface, 'file' | 'offset'>, format: 'cjs' | 'esm', onEvent: (event: EventType) => void, signal?: AbortSignal
): Promise<void> {
    return new Promise(resolve => {
        const workerData: WorkerDataInterface = { options: { ...options, file: scriptFile(spec.path, format), offset: 0 }, path: spec.path, code: spec.code, format };
        const worker = new Worker(new URL('worker.js', import.meta.url), { workerData, stdout: true, stderr: true });
        const abort = (): void => void worker.terminate();
        let reason = 'The worker exited before the suite ended.';
        let done = false;

        const output = (level: LogLevel) => (chunk: Buffer): void => {
            const message = chunk.toString().replace(/\n$/, '');
            if (done || signal?.aborted || !message) return;
            onEvent({ kind: EventKind.Log, suite: options.suite, id: 0, level, line: 0, column: 0, message });
        };

        worker.stdout.on('data', output(LogLevel.Info));
        worker.stderr.on('data', output(LogLevel.Warn));

        signal?.addEventListener('abort', abort, { once: true });
        worker.on('message', (data: Uint8Array) => {
            const event = decodeEvent(data);
            if (!event || signal?.aborted) return;

            done ||= event.kind === EventKind.Done;
            onEvent(event);
            if (done) void worker.terminate();
        });

        worker.on('error', (error: Error) => (reason = `The worker crashed: ${ error.message }`));
        worker.on('exit', code => {
            signal?.removeEventListener('abort', abort);
            if (!done && !signal?.aborted) {
                onEvent({ kind: EventKind.Done, suite: options.suite, duration: 0, errors: [{ name: 'Error', message: `${ reason } (exit code ${ code })`, stack: '' }] });
            }

            resolve();
        });
    });
}

/**
 * Runs the suite of a built spec in the main process, for a debugger attached to it.
 *
 * @param spec - The built spec
 * @param options - The runtime options, without the file and offset
 * @param format - The format of the bundle
 * @param onEvent - Receives each event of the suite, decoded
 * @returns A promise that resolves after the `done` event
 *
 * @remarks
 * Debug mode runs one suite at a time without workers, so a debugger attached with `--inspect` reaches the specs,
 * and the bundle carries its source map inline, so breakpoints bind to the TypeScript sources.
 * The suite installs its globals in the main process, so every global that it added or changed is put back after it,
 * which keeps the console of the reporters and starts the next suite clean.
 * A global that a spec declared at its top level cannot be removed, and stays until the run ends.
 *
 * @example
 * ```ts
 * await runInProcess(spec, { suite: 1, timeout: 5000, debug: true }, 'cjs', event => session.handle(event));
 * ```
 *
 * @see runWorker
 * @since 2.0.0
 */

export async function runInProcess(
    spec: BuiltSpecInterface, options: Omit<RuntimeOptionsInterface, 'file' | 'offset'>, format: 'cjs' | 'esm', onEvent: (event: EventType) => void
): Promise<void> {
    const saved = new Map(Reflect.ownKeys(globalThis).map(key => [ key, Reflect.getOwnPropertyDescriptor(globalThis, key)! ]));
    const workerData = { options: { ...options, file: scriptFile(spec.path, format), offset: 0 }, path: spec.path, code: spec.code + inlineSourceMap(spec.map), format };

    try {
        await runWorker(workerData, data => {
            const event = decodeEvent(data);
            if (event) onEvent(event);
        });
    } finally {
        for (const key of Reflect.ownKeys(globalThis)) if (!saved.has(key)) Reflect.deleteProperty(globalThis, key);
        for (const [ key, descriptor ] of saved) if (descriptor.configurable) Reflect.defineProperty(globalThis, key, descriptor);
    }
}

/**
 * Runs one suite in this worker thread, and posts the bytes of every event to the main process.
 *
 * @param data - The spec, its format, and the runtime options
 * @param post - Receives the copy of every event, by default a transfer through the port of the thread
 * @returns A promise that resolves after `done` is posted
 *
 * @remarks
 * The runtime script `runtime.js`, next to this file, runs first and puts `__xJetRuntime` on the global.
 * Each event is copied into its own buffer and transferred,
 * since the buffer of an encoded event may be a slice of a larger shared pool.
 *
 * A `cjs` bundle runs in this context under the path of the spec, with `require`, `module`, `__filename`, `__dirname`,
 * and `__xJetUrl` on the global, and its `require` resolves from the folder of the spec.
 * An `esm` bundle is written to the file of `options`, in `node_modules/.cache/xjet`, and imported from there,
 * so its bare imports resolve from the project.
 *
 * @example
 * ```ts
 * const events: Array<Uint8Array> = [];
 * await runWorker({ options, path, code, format: 'cjs' }, data => events.push(data));
 * decodeEvent(events[events.length - 1]); // the done event of the suite
 * ```
 *
 * @since 2.0.0
 */

export async function runWorker(
    { options, path, code, format }: WorkerDataInterface, post: (data: Uint8Array<ArrayBuffer>) => void = data => parentPort!.postMessage(data, [ data.buffer ])
): Promise<void> {
    const { file } = options;

    silenceLoaderWarning();
    runInThisContext(readFileSync(new URL('runtime.js', import.meta.url), 'utf8'), { filename: 'xjet:runtime' });
    const runtime = (<{ __xJetRuntime: { install: typeof install } }> <unknown> globalThis).__xJetRuntime;
    const run = runtime.install(options, bytes => post(new Uint8Array(bytes)));

    await run(() => {
        if (format === 'esm') {
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, code);

            return import(pathToFileURL(file).href);
        }

        Object.assign(globalThis, {
            module: { exports: {} },
            require: suiteRequire(path),
            __filename: path,
            __dirname: dirname(path),
            __xJetUrl: pathToFileURL(path).href
        });

        return runInThisContext(code, { filename: path, importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
    });
}

/**
 * Builds the `require` of a spec, whose modules have exports that a mock can replace.
 *
 * @param path - The absolute path of the spec, which ids resolve from
 * @returns The `require`, with `resolve` and `cache` of the Node.js one
 *
 * @remarks
 * The first time that a module loads, its exports object is replaced in the cache by a copy,
 * since the exports of a bundled package are often read-only getters that `xJet.mock` and `xJet.spyOn` cannot replace.
 * Every later `require` of the module gets the same copy, so a mock reaches every caller.
 *
 * @example
 * ```ts
 * const require = suiteRequire('/app/src/a.spec.ts');
 * require('yargs'); // a copy of the exports of yargs
 * ```
 *
 * @since 2.0.0
 */

function suiteRequire(path: string): NodeJS.Require {
    const base = createRequire(path);
    const copied = new Set<string>();

    return Object.assign((id: string): unknown => {
        const exports = <unknown> base(id);
        const cached = base.cache[base.resolve(id)];
        if (!cached || copied.has(cached.id)) return cached ? cached.exports : exports;

        copied.add(cached.id);
        if (typeof cached.exports === 'object' && cached.exports !== null) cached.exports = { ...cached.exports };

        return cached.exports;
    }, base);
}

/**
 * Drops the warning that Node.js prints because the worker lets a spec use `import()`, and keeps every other warning.
 *
 * @remarks
 * A `cjs` bundle runs with `vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER`, so a dynamic import inside it loads as usual.
 * Node.js still marks that constant experimental and warns once in every worker,
 * which would show as a warning log of every suite that says nothing about the spec.
 *
 * @since 2.0.0
 */

function silenceLoaderWarning(): void {
    const emitWarning = process.emitWarning;
    process.emitWarning = <typeof process.emitWarning> function (this: NodeJS.Process, warning: string | Error, ...args: Array<unknown>): void {
        if (String(typeof warning === 'string' ? warning : warning.message).includes('USE_MAIN_CONTEXT_DEFAULT_LOADER')) return;

        return Reflect.apply(emitWarning, this, [ warning, ...args ]);
    };
}
