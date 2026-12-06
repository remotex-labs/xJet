/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface } from '@interfaces/events.interface';

/**
 * A spec file after the build.
 *
 * @since 2.0.0
 */

export interface BuiltSuiteInterface {
    /**
     * The absolute path of the spec source.
     *
     * @since 2.0.0
     */

    source: string;

    /**
     * The absolute path of the bundled script in the cache.
     *
     * @since 2.0.0
     */

    script: string;

    /**
     * The absolute paths of every file bundled into the script, for watch mode.
     *
     * @since 2.0.0
     */

    inputs: Array<string>;

    /**
     * The build error, when the spec could not be bundled.
     *
     * @since 2.0.0
     */

    error?: ErrorPayloadInterface;
}

/**
 * What the cache keeps next to each bundled script.
 *
 * @since 2.0.0
 */

export interface CacheEntryInterface {
    /**
     * The hash of the xJet version and the build options that produced the script.
     *
     * @since 2.0.0
     */

    key: string;

    /**
     * The modification time of every file bundled into the script, by absolute path.
     *
     * @since 2.0.0
     */

    inputs: Record<string, number>;
}
