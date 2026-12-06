/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';

/**
 * The state of a row in the live list.
 *
 * @since 2.0.0
 */

export type RowStateType = 'running' | 'passed' | 'failed' | 'skipped' | 'todo';

/**
 * One row of the live list: a spec file, or a test under it.
 *
 * @since 2.0.0
 */

export interface RowInterface {
    /**
     * The spec file of the row.
     *
     * @since 2.0.0
     */

    source: string;

    /**
     * The full test name, such as `parser › reads numbers`, or `undefined` for the file row.
     *
     * @since 2.0.0
     */

    name?: string;

    /**
     * The state of the test or of the whole file.
     *
     * @since 2.0.0
     */

    state: RowStateType;

    /**
     * When the row started running, from `Date.now()`.
     *
     * @since 2.0.0
     */

    start: number;

    /**
     * The run time once the row finished, in milliseconds.
     *
     * @since 2.0.0
     */

    ms?: number;

    /**
     * Why the test or the file failed.
     *
     * @since 2.0.0
     */

    errors: Array<ResolvedErrorInterface>;
}
