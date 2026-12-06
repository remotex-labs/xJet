/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { Observable, UnsubscribeType } from '@remotex-labs/xobservable';

/**
 * Imports
 */

import { Injectable } from '@remotex-labs/xinject';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { BehaviorSubject, distinctUntilChanged, map } from '@remotex-labs/xobservable';

/**
 * Holds the configuration of the run as a stream, so every service reads the same values
 * and watch mode can react when they change.
 *
 * @remarks
 * The CLI resolves the configuration once, from the defaults, the config file, and the flags,
 * and sets it here with {@link ConfigurationService.set}; services read it with {@link ConfigurationService.getValue}.
 *
 * @example
 * ```ts
 * const timeout = inject(ConfigurationService).getValue(config => config.timeout);
 * ```
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class ConfigurationService {
    /**
     * The current configuration.
     *
     * @since 2.0.0
     */

    private readonly config$ = new BehaviorSubject<ConfigInterface>(DefaultConfiguration);

    /**
     * Returns the configuration, or one value of it.
     *
     * @param selector - Picks the value to return
     * @returns The configuration, or the selected value
     *
     * @since 2.0.0
     */

    getValue(): ConfigInterface;
    getValue<R>(selector: (config: ConfigInterface) => R): R;
    getValue<R>(selector?: (config: ConfigInterface) => R): ConfigInterface | R {
        return selector ? selector(this.config$.value) : this.config$.value;
    }

    /**
     * Streams one value of the configuration, emitting again only when it changes.
     *
     * @param selector - Picks the value
     * @returns The stream of the value
     *
     * @since 2.0.0
     */

    select<R>(selector: (config: ConfigInterface) => R): Observable<R> {
        return <Observable<R>> this.config$.pipe(map(selector), distinctUntilChanged());
    }

    /**
     * Listens to every configuration change, starting with the current one.
     *
     * @param observer - Receives the configuration
     * @returns The function that stops listening
     *
     * @since 2.0.0
     */

    subscribe(observer: (config: ConfigInterface) => void): UnsubscribeType {
        return this.config$.subscribe(observer);
    }

    /**
     * Replaces the configuration.
     *
     * @param config - The resolved configuration
     *
     * @since 2.0.0
     */

    set(config: ConfigInterface): void {
        this.config$.next(config);
    }
}
