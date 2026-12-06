/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { WorkerEventType, WorkerOptionsInterface } from '@interfaces/events.interface';

/**
 * Imports
 */

import { format } from 'node:util';
import { dirname } from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { Session } from 'node:inspector/promises';
import { constants, runInThisContext } from 'node:vm';
import { parentPort, workerData } from 'node:worker_threads';
import { executeSuite, installGlobals } from '@runtime/bootstrap';

/**
 * The options that the host passed to this worker.
 *
 * @since 2.0.0
 */

const options = <WorkerOptionsInterface> workerData;

/**
 * Sends an event to the host.
 *
 * @param event - The event
 *
 * @since 2.0.0
 */

function emit(event: WorkerEventType): void {
    parentPort!.postMessage(event);
}

/**
 * Builds the `require` of the suite, whose package exports can be mocked.
 *
 * @param source - The spec file that requires resolve from
 * @returns The `require` function
 *
 * @remarks
 * Packages that the build leaves external often define their exports as getters, which `xJet.mock` cannot replace.
 * The first `require` of a package swaps its cached exports for a plain copy, so every importer shares one object
 * with writable properties, and a mock of an export reaches the code under test.
 * Node.js built-in modules already have writable exports and are returned as they are.
 *
 * @since 1.0.0
 */

function createSuiteRequire(source: string): NodeJS.Require {
    const base = createRequire(source);
    const copied = new Set<string>();
    const suiteRequire = (id: string): unknown => {
        const exports = base(id);
        const path = base.resolve(id);
        const cached = base.cache[path];
        if (!cached || copied.has(path)) return cached ? cached.exports : exports;

        copied.add(path);
        if (typeof cached.exports === 'object' && cached.exports !== null) cached.exports = { ...cached.exports };

        return cached.exports;
    };

    return Object.assign(suiteRequire, base);
}

/**
 * Drops the warning that Node.js prints the first time a suite uses `import()`.
 *
 * @remarks
 * The suite runs with `USE_MAIN_CONTEXT_DEFAULT_LOADER` so `import()` works, which Node.js still marks experimental.
 * The warning concerns xJet's own setup, not the code under test, so only that one warning is dropped;
 * every other warning reaches the report as before.
 *
 * @since 2.0.0
 */

function silenceLoaderWarning(): void {
    const emitWarning = process.emitWarning;
    process.emitWarning = <typeof process.emitWarning> function (this: NodeJS.Process, warning: string | Error, ...args: Array<unknown>): void {
        const message = typeof warning === 'string' ? warning : warning.message;
        if (message.includes('USE_MAIN_CONTEXT_DEFAULT_LOADER')) return;

        return Reflect.apply(emitWarning, this, [ warning, ...args ]);
    };
}

/**
 * Starts V8 precise coverage for this worker.
 *
 * @returns The inspector session, or `undefined` when coverage is off
 *
 * @remarks
 * Block coverage with call counts gives branch-level data, which the host maps back to the sources.
 *
 * @since 2.0.0
 */

async function startCoverage(): Promise<Session | undefined> {
    if (!options.coverage) return undefined;
    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });

    return session;
}

/**
 * Runs the suite in this worker: the test API and the CommonJS variables as globals, then the suite script itself.
 *
 * @remarks
 * The script runs in this context, so its top-level declarations become globals that `xJet.mock` can reach,
 * and the default loader lets `import()` in a spec or in the code under test load modules as Node.js would.
 *
 * @since 2.0.0
 */

async function main(): Promise<void> {
    Error.stackTraceLimit = 50;
    silenceLoaderWarning();
    installGlobals(options, emit, format, {
        require: createSuiteRequire(options.source),
        module: { exports: {} },
        __filename: options.source,
        __dirname: dirname(options.source),
        __xJetUrl: pathToFileURL(options.source).href
    });

    const session = await startCoverage();
    await executeSuite(options, emit, () => {
        runInThisContext(readFileSync(options.script, 'utf8'), {
            filename: options.script,
            importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER
        });
    }, async () => {
        if (!session) return undefined;

        const { result } = await session.post('Profiler.takePreciseCoverage');
        const url = pathToFileURL(options.script).href;
        session.disconnect();

        return result.filter(script => script.url === url || script.url === options.script).flatMap(script => script.functions);
    });
}

main();
