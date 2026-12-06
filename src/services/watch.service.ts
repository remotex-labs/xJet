/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FSWatcher } from 'node:fs';
import type { CompleteType, ErrorType, NextType, ObserverInterface, UnsubscribeType } from '@remotex-labs/xobservable';

/**
 * Imports
 */

import { watch } from 'node:fs';
import { join } from 'node:path';
import { Subject } from '@remotex-labs/xobservable';
import { Injectable, inject } from '@remotex-labs/xinject';
import { matcher, toPosix } from '@components/glob.component';
import { ConfigurationService } from '@services/configuration.service';

/**
 * Streams the files of the project that change, in batches.
 *
 * @remarks
 * The recursive `fs.watch` opens on the first subscription and closes after the last one unsubscribes.
 * Changes within 100 ms batch into one emission of absolute paths,
 * and paths that the configured `exclude` matches are ignored.
 *
 * @example
 * ```ts
 * inject(WatchService).subscribe(files => console.log([ ...files ]));
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class WatchService extends Subject<Set<string>> {
    /**
     * The open watcher, while anyone subscribes.
     *
     * @since 2.0.0
     */

    private watcher?: FSWatcher;

    /**
     * The number of subscriptions.
     *
     * @since 2.0.0
     */

    private subscriptions = 0;

    /**
     * The changes waiting for the debounce, and its timer.
     *
     * @since 2.0.0
     */

    private pending = new Set<string>();
    private timer?: ReturnType<typeof setTimeout>;

    /**
     * The configuration of the run.
     *
     * @since 2.0.0
     */

    private readonly config = inject(ConfigurationService);

    /**
     * Subscribes to the batches, opening the watcher for the first subscriber.
     *
     * @param observerOrNext - Receives each batch of changed paths
     * @param error - Receives an error of the watcher
     * @param complete - Called when the stream completes
     * @returns The function that unsubscribes, closing the watcher after the last subscriber
     *
     * @since 2.0.0
     */

    override subscribe(
        observerOrNext?: ObserverInterface<Set<string>> | NextType<Set<string>>, error?: ErrorType, complete?: CompleteType
    ): UnsubscribeType {
        const unsubscribe = super.subscribe(observerOrNext, error, complete);
        if (++this.subscriptions === 1) this.start();

        return this.toUnsubscribe(() => {
            unsubscribe();
            if (--this.subscriptions === 0) this.stop();
        });
    }

    /**
     * Opens the recursive watcher on the working folder.
     *
     * @since 2.0.0
     */

    private start(): void {
        const cwd = process.cwd();
        const ignored = matcher(this.config.getValue(config => config.exclude));

        this.watcher = watch(cwd, { recursive: true }, (_, name) => {
            if (!name || ignored(toPosix(name))) return;
            this.pending.add(join(cwd, name));
            clearTimeout(this.timer);
            this.timer = setTimeout(() => {
                const batch = this.pending;
                this.pending = new Set();
                this.next(batch);
            }, 100);
        });
    }

    /**
     * Closes the watcher and drops the pending changes.
     *
     * @since 2.0.0
     */

    private stop(): void {
        clearTimeout(this.timer);
        this.watcher?.close();
        this.watcher = undefined;
        this.pending.clear();
    }
}
