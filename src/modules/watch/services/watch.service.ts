/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FSWatcher } from 'fs';
import type { CompleteType, ErrorType, NextType, ObserverInterface, UnsubscribeType } from '@remotex-labs/xobservable';

/**
 * Imports
 */

import { watch } from 'fs';
import { join } from 'path';
import { Subject } from '@remotex-labs/xobservable';

/**
 * The stream of the project files that change, in batches.
 *
 * @remarks
 * The recursive `fs.watch` opens on the first subscription and closes after the last one unsubscribes.
 * Changes within 100 ms batch into one emission of absolute paths,
 * and paths inside `node_modules` or a folder whose name starts with a dot, such as `.git`, are ignored.
 * The ignored paths are the same ones that the spec search skips.
 *
 * @example
 * ```ts
 * new WatchService().subscribe(files => console.log([ ...files ])); // [ '/project/src/a.ts' ] after a save
 * ```
 *
 * @since 2.0.0
 */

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
     * The changed paths that wait for the debounce to end.
     *
     * @since 2.0.0
     */

    private pending = new Set<string>();

    /**
     * The debounce timer, which every new change restarts.
     *
     * @since 2.0.0
     */

    private timer?: ReturnType<typeof setTimeout>;

    /**
     * Subscribes to the batches, opening the watcher for the first subscriber.
     *
     * @param observerOrNext - Receives each batch of changed paths
     * @param error - Receives an error of the watcher
     * @param complete - Called when the stream completes
     * @returns The function that unsubscribes, closing the watcher after the last subscriber
     *
     * @remarks
     * It counts the subscriptions itself, so the watcher is open exactly while one or more subscribers remain.
     *
     * @example
     * ```ts
     * const unsubscribe = service.subscribe(files => rerun(files)); // the watcher opens
     * unsubscribe();                                                // the watcher closes
     * ```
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
     * @remarks
     * Each change outside `node_modules` and the dot folders adds its absolute path to the pending set
     * and restarts the 100 ms timer that emits the set as one batch.
     *
     * @since 2.0.0
     */

    private start(): void {
        const cwd = process.cwd();
        this.watcher = watch(cwd, { recursive: true }, (_, name) => {
            if (!name || name.split(/[\\/]/).some(part => part === 'node_modules' || part.startsWith('.'))) return;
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
     * @remarks
     * It also clears the timer, so a batch that was waiting never emits after the last subscriber leaves.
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
