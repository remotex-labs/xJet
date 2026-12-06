/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { LocationInterface } from '@events/interfaces/events.interface';

/**
 * A test or hook body, which may return a promise or take a `done` callback.
 *
 * @since 2.0.0
 */

export type BlockType = (this: unknown, ...args: Array<unknown>) => unknown;

/**
 * The modifiers that `.skip`, `.only`, `.todo`, and `.failing` set.
 *
 * @since 2.0.0
 */

export interface FlagsInterface {
    skip?: boolean;
    only?: boolean;
    todo?: boolean;
    failing?: boolean;
}

/**
 * The four hook lists of a describe.
 *
 * @since 2.0.0
 */

export interface HooksInterface {
    beforeAll: Array<HookInterface>;
    afterAll: Array<HookInterface>;
    beforeEach: Array<HookInterface>;
    afterEach: Array<HookInterface>;
}

/**
 * One registered hook.
 *
 * @since 2.0.0
 */

export interface HookInterface {
    /**
     * The hook body.
     *
     * @since 2.0.0
     */

    fn: BlockType;

    /**
     * The timeout in milliseconds.
     *
     * @since 2.0.0
     */

    timeout: number;
}

/**
 * A describe block and what it contains, in declaration order.
 *
 * @since 2.0.0
 */

export interface DescribeNodeInterface {
    kind: 'describe';

    /**
     * The describe name, empty for the root of the suite.
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The enclosing describe, `undefined` for the root.
     *
     * @since 2.0.0
     */

    parent?: DescribeNodeInterface;

    /**
     * The tests and nested describes, in declaration order.
     *
     * @since 2.0.0
     */

    children: Array<DescribeNodeInterface | TestNodeInterface>;

    /**
     * The hooks registered directly in this describe.
     *
     * @since 2.0.0
     */

    hooks: HooksInterface;

    /**
     * The modifiers of the describe.
     *
     * @since 2.0.0
     */

    flags: FlagsInterface;
}

/**
 * One test.
 *
 * @since 2.0.0
 */

export interface TestNodeInterface {
    kind: 'test';

    /**
     * The test name.
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The enclosing describe.
     *
     * @since 2.0.0
     */

    parent: DescribeNodeInterface;

    /**
     * The test body, `undefined` for a todo.
     *
     * @since 2.0.0
     */

    fn?: BlockType;

    /**
     * The arguments of an `.each` case.
     *
     * @since 2.0.0
     */

    args: Array<unknown>;

    /**
     * The timeout in milliseconds.
     *
     * @since 2.0.0
     */

    timeout: number;

    /**
     * The modifiers of the test.
     *
     * @since 2.0.0
     */

    flags: FlagsInterface;

    /**
     * Where the test was declared in the generated script.
     *
     * @since 2.0.0
     */

    location?: LocationInterface;
}
