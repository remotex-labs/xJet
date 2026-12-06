/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WatchService } from '@services/watch.service';
import { forceInject, inject } from '@remotex-labs/xinject';
import { ConfigurationService } from '@services/configuration.service';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { mkdtempSync, realpathSync, rmSync, watch, writeFileSync } from 'node:fs';

/**
 * Tests
 */

describe('WatchService', () => {
    describe('with a stubbed watcher', () => {
        const cwd = '/project';
        let close: ReturnType<typeof xJet.fn>;
        let service: WatchService;

        const changed = (name: string | null): void => {
            const listener = <(event: string, name: string | null) => void> (<any> watch).mock.calls[0][2];
            listener('change', name);
        };

        beforeEach(() => {
            xJet.restoreAllMocks();
            xJet.useFakeTimers();

            close = xJet.fn();
            xJet.mock(watch).mockReturnValue(<any> { close });
            xJet.spyOn(process, 'cwd').mockReturnValue(cwd);
            inject(ConfigurationService).set({ ...DefaultConfiguration, exclude: [ ...DefaultConfiguration.exclude, 'dist' ] });
            service = forceInject(WatchService);
        });

        afterEach(() => {
            xJet.useRealTimers();
            xJet.restoreAllMocks();
            inject(ConfigurationService).set(DefaultConfiguration);
        });

        describe('subscribe', () => {
            test('should not watch before anyone subscribes', () => {
                expect(watch).not.toHaveBeenCalled();
            });

            test('should open one recursive watcher on the working folder for the first subscriber', () => {
                service.subscribe(() => undefined);
                service.subscribe(() => undefined);

                expect(watch).toHaveBeenCalledTimes(1);
                expect(watch).toHaveBeenCalledWith(cwd, { recursive: true }, expect.any(Function));
            });

            test('should close the watcher only after the last subscriber leaves', () => {
                const first = service.subscribe(() => undefined);
                const second = service.subscribe(() => undefined);
                first();

                expect(close).not.toHaveBeenCalled();

                second();

                expect(close).toHaveBeenCalledTimes(1);
            });

            test('should open a new watcher for a subscriber after the last one left', () => {
                service.subscribe(() => undefined)();
                service.subscribe(() => undefined);

                expect(watch).toHaveBeenCalledTimes(2);
            });
        });

        describe('the batches it emits', () => {
            test('should hand the absolute paths changed within 100 ms as one batch', () => {
                const batches: Array<Set<string>> = [];
                service.subscribe(batch => batches.push(batch));
                changed('src/a.ts');
                xJet.advanceTimersByTime(50);
                changed('src/b.ts');
                changed('src/a.ts');
                xJet.advanceTimersByTime(99);

                expect(batches).toEqual([]);

                xJet.advanceTimersByTime(1);

                expect(batches).toEqual([ new Set([ join(cwd, 'src/a.ts'), join(cwd, 'src/b.ts') ]) ]);
            });

            test('should start a new batch after one is handed out', () => {
                const batches: Array<Set<string>> = [];
                service.subscribe(batch => batches.push(batch));
                changed('a.ts');
                xJet.advanceTimersByTime(100);
                changed('b.ts');
                xJet.advanceTimersByTime(100);

                expect(batches).toEqual([ new Set([ join(cwd, 'a.ts') ]), new Set([ join(cwd, 'b.ts') ]) ]);
            });

            test('should ignore the paths that the configuration excludes and events without a name', () => {
                const batches: Array<Set<string>> = [];
                service.subscribe(batch => batches.push(batch));
                changed('node_modules/pkg/index.js');
                changed('dist/index.js');
                changed('.git/HEAD');
                changed(null);
                xJet.advanceTimersByTime(200);

                expect(batches).toEqual([]);
            });

            test('should drop the pending changes when the last subscriber leaves', () => {
                const batches: Array<Set<string>> = [];
                const unsubscribe = service.subscribe(batch => batches.push(batch));
                changed('a.ts');
                unsubscribe();
                xJet.advanceTimersByTime(200);
                service.subscribe(batch => batches.push(batch));
                changed('b.ts');
                xJet.advanceTimersByTime(100);

                expect(batches).toEqual([ new Set([ join(cwd, 'b.ts') ]) ]);
            });
        });
    });

    describe('on a real folder', () => {
        let folder: string;

        beforeEach(() => {
            xJet.restoreAllMocks();

            folder = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-watch-')));
            xJet.spyOn(process, 'cwd').mockReturnValue(folder);
        });

        afterEach(() => {
            xJet.restoreAllMocks();
            rmSync(folder, { recursive: true, force: true });
        });

        test('should report a file written inside the working folder', async () => {
            const service = forceInject(WatchService);
            const batch = new Promise<Set<string>>(resolve => {
                const unsubscribe = service.subscribe(paths => {
                    unsubscribe();
                    resolve(paths);
                });
            });

            await new Promise(resolve => setTimeout(resolve, 50));
            writeFileSync(join(folder, 'a.ts'), 'changed');

            expect([ ...await batch ]).toContain(join(folder, 'a.ts'));
        });
    });
});
