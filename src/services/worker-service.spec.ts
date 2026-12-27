/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { EventType } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { tmpdir } from 'os';
import { join } from 'path';
import { EventEmitter } from 'events';
import { Worker } from 'worker_threads';
import { encodeEvent } from '@components/protocol.component';
import { EventKind, LogLevel } from '@constants/protocol.constant';
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'fs';
import { runInProcess, runInWorker, runWorker, scriptFile } from '@services/worker.service';

/**
 * Tests
 */

// The real readFileSync, kept before a test swaps the binding to serve a stand-in runtime
const read = readFileSync;

const spec = <any> { path: '/app/a.spec.ts', code: 'spec code', map: '', inputs: [] };
const done = (suite: number): EventType => ({ kind: EventKind.Done, suite, duration: 1, errors: [] });

describe('scriptFile', () => {
    test('should run a cjs bundle under the path of its spec', () => {
        expect(scriptFile('/app/a.spec.ts', 'cjs')).toBe('/app/a.spec.ts');
    });

    test('should run an esm bundle from a file of the cache folder in the project, the same one each time', () => {
        const file = scriptFile('/app/a.spec.ts', 'esm');

        expect(file).toMatch(new RegExp(`^${ join(process.cwd(), 'node_modules', '.cache', 'xjet') }/[0-9a-f]{16}\\.mjs$`));
        expect(scriptFile('/app/a.spec.ts', 'esm')).toBe(file);
    });
});

describe('runInWorker', () => {
    let worker: EventEmitter & { terminate: ReturnType<typeof xJet.fn>; stdout: EventEmitter; stderr: EventEmitter };
    let created: any;

    beforeEach(() => {
        xJet.restoreAllMocks();

        worker = Object.assign(new EventEmitter(), { terminate: xJet.fn(() => Promise.resolve(0)), stdout: new EventEmitter(), stderr: new EventEmitter() });
        created = xJet.mock(Worker).mockImplementation(<any> (() => worker));
    });

    test('should hand the worker the spec and the options, with the file and offset set', () => {
        void runInWorker(spec, { suite: 4, timeout: 50 }, 'cjs', () => undefined);

        expect(created.mock.calls[0][1]).toEqual({
            workerData: { options: { suite: 4, timeout: 50, file: '/app/a.spec.ts', offset: 0 }, path: '/app/a.spec.ts', code: 'spec code', format: 'cjs' },
            stdout: true,
            stderr: true
        });
    });

    test('should hand on every event, and stop the worker once done arrives', async () => {
        const events: Array<EventType> = [];
        const ended = runInWorker(spec, { suite: 1, timeout: 50 }, 'cjs', event => events.push(event));
        worker.emit('message', encodeEvent(done(1)));
        worker.emit('message', new Uint8Array([ 99 ]));
        worker.emit('exit', 1);
        await ended;

        expect(events).toEqual([ done(1) ]);
        expect(worker.terminate).toHaveBeenCalledTimes(1);
    });

    test('should hand on what the spec writes to stdout and stderr as logs of the suite', async () => {
        const events: Array<EventType> = [];
        const ended = runInWorker(spec, { suite: 5, timeout: 50 }, 'cjs', event => events.push(event));
        worker.stdout.emit('data', Buffer.from('printed\n'));
        worker.stderr.emit('data', Buffer.from('warned\n'));
        worker.emit('message', encodeEvent(done(5)));
        worker.stdout.emit('data', Buffer.from('after done\n'));
        worker.emit('exit', 0);
        await ended;

        const seen = events.map(event => event.kind === EventKind.Log ? [ event.level, event.message ] : event.kind);

        expect(seen).toEqual([[ LogLevel.Info, 'printed' ], [ LogLevel.Warn, 'warned' ], EventKind.Done ]);
    });

    test('should end the suite with the reason when the worker crashes before done', async () => {
        const events: Array<EventType> = [];
        const ended = runInWorker(spec, { suite: 2, timeout: 50 }, 'cjs', event => events.push(event));
        worker.emit('error', new Error('out of memory'));
        worker.emit('exit', 1);
        await ended;

        const message = 'The worker crashed: out of memory (exit code 1)';

        expect(events).toEqual([ expect.objectContaining({ kind: EventKind.Done, suite: 2, errors: [ expect.objectContaining({ message }) ] }) ]);
    });

    test('should stop the worker on abort and send nothing more', async () => {
        const controller = new AbortController();
        const events: Array<EventType> = [];
        const ended = runInWorker(spec, { suite: 3, timeout: 50 }, 'cjs', event => events.push(event), controller.signal);
        controller.abort();
        worker.emit('message', encodeEvent(done(3)));
        worker.emit('exit', 1);
        await ended;

        expect(worker.terminate).toHaveBeenCalled();
        expect(events).toEqual([]);
    });
});

describe('runWorker', () => {
    const names = [ 'module', 'require', '__filename', '__dirname', '__xJetUrl', '__xJetRuntime', '__installed', '__ran' ];
    let saved: Record<string, unknown>;
    let root: string;

    beforeEach(() => {
        xJet.restoreAllMocks();

        root = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-worker-')));
        saved = Object.fromEntries(names.map(name => [ name, (<any> globalThis)[name] ]));
        xJet.spyOn(process, 'cwd').mockReturnValue(root);
        xJet.mock(readFileSync).mockImplementation(<any> ((path: unknown, ...rest: Array<unknown>) => String(path).endsWith('runtime.js')
            ? 'var __xJetRuntime = { install: (options, dispatch) => { globalThis.__installed = options; '
                + 'return async collect => { await collect(); dispatch(new Uint8Array([ 1, 2 ])); }; } };'
            : Reflect.apply(read, undefined, [ path, ...rest ])));
    });

    afterEach(() => {
        xJet.restoreAllMocks();
        for (const name of names) (<any> globalThis)[name] = saved[name];
    });

    test('should run a cjs bundle under its path with the CommonJS globals, and post a copy of each event', async () => {
        const path = join(root, 'a.spec.ts');
        writeFileSync(join(root, 'helper.cjs'), 'module.exports = { value: 7 };');
        const posted: Array<Uint8Array> = [];
        const code = 'globalThis.__ran = [ require("./helper.cjs").value, __filename, typeof module.exports, __xJetUrl.startsWith("file:") ];';
        await runWorker({ options: { suite: 1, timeout: 50, file: path, offset: 0 }, path, code, format: 'cjs' }, data => posted.push(data));

        expect((<any> globalThis).__installed).toEqual({ suite: 1, timeout: 50, file: path, offset: 0 });
        expect((<any> globalThis).__ran).toEqual([ 7, path, 'object', true ]);
        expect(posted).toEqual([ new Uint8Array([ 1, 2 ]) ]);
    });

    test('should import an esm bundle from its file in the cache folder', async () => {
        const path = join(root, 'a.spec.ts');
        const file = scriptFile(path, 'esm');
        await runWorker({ options: { suite: 1, timeout: 50, file, offset: 0 }, path, code: 'globalThis.__ran = import.meta.url;', format: 'esm' }, () => undefined);

        expect((<any> globalThis).__ran).toBe(`file://${ file }`);
        expect(read(file, 'utf8')).toBe('globalThis.__ran = import.meta.url;');
    });
});

describe('runInProcess', () => {
    const done = [ ...encodeEvent({ kind: EventKind.Done, suite: 4, duration: 1, errors: [] }) ];

    beforeEach(() => {
        xJet.restoreAllMocks();
        xJet.mock(readFileSync).mockImplementation(<any> ((path: unknown, ...rest: Array<unknown>) => String(path).endsWith('runtime.js')
            ? `var __xJetRuntime = { install: (options, dispatch) => async collect => { await collect(); dispatch(new Uint8Array(${ JSON.stringify(done) })); } };`
            : Reflect.apply(read, undefined, [ path, ...rest ])));
    });

    test('should run the suite in this process, hand over its events, and put back every global that it touched', async () => {
        const events: Array<EventType> = [];
        const original = console;
        const url = (<any> globalThis).__xJetUrl;
        const spec = <any> { path: join(tmpdir(), 'a.spec.ts'), code: 'globalThis.__leaked = 1; globalThis.console = "replaced";', map: '' };
        await runInProcess(spec, { suite: 4, timeout: 50, debug: true }, 'cjs', event => events.push(event));

        expect(events).toEqual([{ kind: EventKind.Done, suite: 4, duration: 1, errors: [] }]);
        expect([ console, '__leaked' in globalThis, (<any> globalThis).__xJetUrl ]).toEqual([ original, false, url ]);
    });
});
