/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { RunResultInterface, WatchHandlersInterface } from '@watch/interfaces/watch-module.interface';

/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { WatchModule } from '@watch/watch.module';
import { forceInject } from '@remotex-labs/xinject';
import { ConfigurationService } from '@services/configuration.service';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { DefaultConfiguration } from '@constants/configuration.constant';

/**
 * Tests
 */

const root = mkdtempSync(join(tmpdir(), 'xjet-watch-'));
const a = join(root, 'a.spec.ts');
const b = join(root, 'b.spec.ts');
const shared = join(root, 'shared.ts');

const result = (failed: Array<string> = []): RunResultInterface => ({
    passed: failed.length === 0,
    failed,
    suites: [
        { source: a, script: '', inputs: [ a, shared ] },
        { source: b, script: '', inputs: [ b ] }
    ]
});

let watch: any;
let handlers: WatchHandlersInterface & { run: ReturnType<typeof xJet.fn>; reload: ReturnType<typeof xJet.fn> };

beforeAll(() => {
    mkdirSync(root, { recursive: true });
    for (const file of [ a, b, shared ]) writeFileSync(file, '');
    xJet.spyOn(process, 'cwd').mockReturnValue(root);
    xJet.spyOn(process.stdout, 'write').mockImplementation(() => true);
});

afterAll(() => {
    xJet.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
});

beforeEach(() => {
    forceInject(ConfigurationService).set({ ...DefaultConfiguration, exclude: [ ...DefaultConfiguration.exclude ] });
    watch = forceInject(WatchModule);
    handlers = <any> {
        configFile: 'xJet/config.xjet.ts',
        run: xJet.fn(async (): Promise<RunResultInterface> => result()),
        reload: xJet.fn(async (): Promise<void> => undefined)
    };

    watch.handlers = handlers;
    watch.remember(result([ b ]));
});

describe('WatchModule', () => {
    describe('the specs a change reruns', () => {
        test('should rerun the spec that bundles a changed file', async () => {
            await watch.changed(new Set([ shared ]));

            expect(handlers.run).toHaveBeenCalledWith([ a ]);
        });

        test('should run a spec file that changed itself', async () => {
            await watch.changed(new Set([ b ]));

            expect(handlers.run).toHaveBeenCalledWith([ b ]);
        });

        test('should run nothing for a file that no spec bundles', async () => {
            await watch.changed(new Set([ join(root, 'notes.md') ]));

            expect(handlers.run).not.toHaveBeenCalled();
        });

        test('should reload the config and run every spec when the config file changes', async () => {
            await watch.changed(new Set([ resolve('xJet/config.xjet.ts') ]));

            expect(handlers.reload).toHaveBeenCalled();
            expect(handlers.run).toHaveBeenCalledWith([ a, b ]);
        });
    });

    describe('the keys', () => {
        test('should rerun only the failed specs on f', async () => {
            watch.key({ name: 'f' });
            await watch.queue;

            expect(handlers.run).toHaveBeenCalledWith([ b ]);
        });

        test('should run every spec on a', async () => {
            watch.key({ name: 'a' });
            await watch.queue;

            expect(handlers.run).toHaveBeenCalledWith([ a, b ]);
        });

        test('should ignore keys while a run is going', async () => {
            watch.busy = true;
            watch.key({ name: 'a' });
            await watch.queue;

            expect(handlers.run).not.toHaveBeenCalled();
        });

        test('should toggle verbose on v', async () => {
            const config = forceInject(ConfigurationService);
            xJet.spyOn(config, 'set');
            watch.config = config;

            watch.key({ name: 'v' });
            await watch.queue.catch(() => undefined);

            expect(config.set).toHaveBeenCalledWith(expect.objectContaining({ verbose: true }));
        });
    });

    describe('the failures it keeps', () => {
        test('should forget a failure once its spec passes', () => {
            watch.remember({ passed: true, failed: [], suites: [{ source: b, script: '', inputs: [ b ] }] });

            expect([ ...watch.failed ]).toEqual([]);
            expect(watch.passed).toBe(true);
        });

        test('should keep the failure of a spec that did not run', () => {
            watch.remember({ passed: true, failed: [], suites: [{ source: a, script: '', inputs: [ a ] }] });

            expect([ ...watch.failed ]).toEqual([ b ]);
            expect(watch.passed).toBe(false);
        });
    });
});
