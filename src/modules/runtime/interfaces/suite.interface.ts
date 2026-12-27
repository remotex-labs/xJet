/**
 * A test or hook body, which may take a `done` callback or return a promise.
 *
 * @remarks
 * A body that declares one parameter more than its arguments receives the `done` callback.
 *
 * @example
 * ```ts
 * const body: BlockType = async () => expect(await load()).toBeTruthy();
 * ```
 *
 * @since 2.0.0
 */

export type BlockType = (...args: Array<unknown>) => unknown;

/**
 * The modifiers that a test or a `describe` was declared with.
 *
 * @remarks
 * Each flag getter of `test` and `describe` adds one, and a flag that clashes with one already chosen throws.
 *
 * @example
 * ```ts
 * test.only.failing('breaks', () => {}); // flags: { only: true, failing: true }
 * ```
 *
 * @since 2.0.0
 */

export interface FlagsInterface {
    /**
     * Whether the node was declared with `.skip`.
     *
     * @remarks
     * A skipped `describe` skips every test inside it.
     *
     * @example
     * ```ts
     * node.flags.skip; // true for test.skip(...)
     * ```
     *
     * @since 2.0.0
     */

    skip?: boolean;

    /**
     * Whether the node was declared with `.only`.
     *
     * @remarks
     * Once any node of the suite has it, every test outside such a node is skipped.
     *
     * @example
     * ```ts
     * node.flags.only; // true for test.only(...)
     * ```
     *
     * @since 2.0.0
     */

    only?: boolean;

    /**
     * Whether the test was declared with `.todo`, or without a body.
     *
     * @example
     * ```ts
     * node.flags.todo; // true for test('later')
     * ```
     *
     * @since 2.0.0
     */

    todo?: boolean;

    /**
     * Whether the test was declared with `.failing`, so it passes when it fails.
     *
     * @remarks
     * A passing `.failing` test fails with a `FailingError`.
     *
     * @example
     * ```ts
     * node.flags.failing; // true for test.failing(...)
     * ```
     *
     * @since 2.0.0
     */

    failing?: boolean;
}

/**
 * One hook of a `describe`.
 *
 * @remarks
 * The `describe` keeps its hooks in one list for each kind, in the order of their declaration.
 *
 * @example
 * ```ts
 * const hook: HookInterface = { fn: () => reset(), timeout: 5000 };
 * ```
 *
 * @since 2.0.0
 */

export interface HookInterface {
    /**
     * The body of the hook.
     *
     * @example
     * ```ts
     * hook.fn(); // runs the hook body
     * ```
     *
     * @since 2.0.0
     */

    fn: BlockType;

    /**
     * How long the hook may run, in milliseconds.
     *
     * @remarks
     * It is the timeout given to the hook, or the default timeout of the suite.
     *
     * @example
     * ```ts
     * hook.timeout; // 5000
     * ```
     *
     * @since 2.0.0
     */

    timeout: number;
}

/**
 * The fields that a test and a `describe` share.
 *
 * @remarks
 * Each node gets its id when the spec declares it, which every event of the node carries.
 *
 * @example
 * ```ts
 * node.id;       // 3
 * node.name;     // 'adds'
 * node.location; // [ 12, 5 ]
 * ```
 *
 * @since 2.0.0
 */

export interface NodeInterface {
    /**
     * The id of the node, unique in its suite, `0` for the root.
     *
     * @remarks
     * Ids count up from `1` in the order of declaration.
     *
     * @example
     * ```ts
     * node.id; // 3
     * ```
     *
     * @since 2.0.0
     */

    id: number;

    /**
     * The name that the spec gave the node.
     *
     * @remarks
     * For an `.each` case it is the name after the placeholders are filled in.
     *
     * @example
     * ```ts
     * node.name; // 'adds'
     * ```
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The enclosing `describe`, absent for the root.
     *
     * @remarks
     * A node declared outside any `describe` has the root as its parent.
     *
     * @example
     * ```ts
     * node.parent?.name; // 'Calculator'
     * ```
     *
     * @since 2.0.0
     */

    parent?: DescribeNodeInterface;

    /**
     * The modifiers of the node.
     *
     * @example
     * ```ts
     * node.flags; // { skip: true }
     * ```
     *
     * @since 2.0.0
     */

    flags: FlagsInterface;

    /**
     * The line and column of the declaration in the spec bundle, `[ 0, 0 ]` when unknown.
     *
     * @remarks
     * The line counts from the start of the spec bundle, not from the start of the script that wraps it.
     *
     * @example
     * ```ts
     * node.location; // [ 12, 5 ]
     * ```
     *
     * @since 2.0.0
     */

    location: [ number, number ];
}

/**
 * A `describe`, with its children and hooks.
 *
 * @remarks
 * The root of a suite is a `describe` too, with the id `0` and an empty name.
 *
 * @example
 * ```ts
 * const hooks = { beforeAll: [], afterAll: [], beforeEach: [], afterEach: [] };
 * const node: DescribeNodeInterface = { ...fields, children: [], hooks };
 * ```
 *
 * @since 2.0.0
 */

export interface DescribeNodeInterface extends NodeInterface {
    /**
     * The tests and `describe` blocks inside, in the order of their declaration.
     *
     * @remarks
     * With a seed, the run visits them in a shuffled order, but this list keeps the order of declaration.
     *
     * @example
     * ```ts
     * node.children.length; // 2
     * ```
     *
     * @since 2.0.0
     */

    children: Array<DescribeNodeInterface | TestNodeInterface>;

    /**
     * The hooks of the `describe`, by kind.
     *
     * @remarks
     * The `beforeEach` and `afterEach` hooks apply to every test below the `describe`, at any depth.
     *
     * @example
     * ```ts
     * node.hooks.beforeEach; // [ { fn, timeout: 5000 } ]
     * ```
     *
     * @since 2.0.0
     */

    hooks: Record<'beforeAll' | 'afterAll' | 'beforeEach' | 'afterEach', Array<HookInterface>>;
}

/**
 * A test.
 *
 * @remarks
 * A test without a body is a todo and never runs.
 *
 * @example
 * ```ts
 * const test: TestNodeInterface = { ...fields, fn: () => {}, args: [], timeout: 5000 };
 * ```
 *
 * @since 2.0.0
 */

export interface TestNodeInterface extends NodeInterface {
    /**
     * The body, absent for a `todo`.
     *
     * @example
     * ```ts
     * test.fn; // the body that the spec passed
     * ```
     *
     * @since 2.0.0
     */

    fn?: BlockType;

    /**
     * The arguments of the body, the row of an `.each` table.
     *
     * @remarks
     * A test declared without `.each` has no arguments.
     *
     * @example
     * ```ts
     * test.args; // [ 1, 2 ]
     * ```
     *
     * @since 2.0.0
     */

    args: Array<unknown>;

    /**
     * How long the body may run, in milliseconds.
     *
     * @remarks
     * It is the timeout given to the test, or the default timeout of the suite.
     *
     * @example
     * ```ts
     * test.timeout; // 5000
     * ```
     *
     * @since 2.0.0
     */

    timeout: number;
}

/**
 * The options that the main process gives the runtime of one suite.
 *
 * @remarks
 * The optional fields select and order the tests, and the required ones place the spec in its script.
 *
 * @example
 * ```ts
 * install({ suite: 1, timeout: 5000, file: '/app/a.spec.js', offset: 2, bail: true }, dispatch);
 * ```
 *
 * @since 2.0.0
 */

export interface RuntimeOptionsInterface {
    /**
     * The id of the suite, which every event carries.
     *
     * @example
     * ```ts
     * options.suite; // 1
     * ```
     *
     * @since 2.0.0
     */

    suite: number;

    /**
     * The default timeout of tests and hooks, in milliseconds.
     *
     * @remarks
     * A test or hook that passes its own timeout overrides it.
     *
     * @example
     * ```ts
     * options.timeout; // 5000
     * ```
     *
     * @since 2.0.0
     */

    timeout: number;

    /**
     * The filename that the spec runs under, which picks its frames out of a stack.
     *
     * @example
     * ```ts
     * options.file; // '/app/a.spec.js'
     * ```
     *
     * @since 2.0.0
     */

    file: string;

    /**
     * The number of lines in front of the spec bundle in the script, which come off every location.
     *
     * @example
     * ```ts
     * options.offset; // 2
     * ```
     *
     * @since 2.0.0
     */

    offset: number;

    /**
     * The source of the pattern that the full name of a test, `describe > test`, must match.
     *
     * @remarks
     * A test also runs when it matches one of the paths in `exact`.
     *
     * @example
     * ```ts
     * options.filter; // 'Calculator > add'
     * ```
     *
     * @since 2.0.0
     */

    filter?: string;

    /**
     * The name paths of the tests to run, where a path that names a `describe` runs everything inside it.
     *
     * @remarks
     * A path matches a test when the names of the test start with every name of the path.
     *
     * @example
     * ```ts
     * options.exact; // [ [ 'Calculator', 'adds' ] ]
     * ```
     *
     * @since 2.0.0
     */

    exact?: Array<Array<string>>;

    /**
     * The seed that orders the children of each `describe`, absent to run them in the order of their declaration.
     *
     * @remarks
     * The same seed gives the same order on every run.
     *
     * @example
     * ```ts
     * options.seed; // 42
     * ```
     *
     * @since 2.0.0
     */

    seed?: number;

    /**
     * Whether the first failed test stops the rest of the suite.
     *
     * @remarks
     * The tests after the failure never start and send no events.
     *
     * @example
     * ```ts
     * options.bail; // true
     * ```
     *
     * @since 2.0.0
     */

    bail?: boolean;

    /**
     * What happens to every mock before each test, where `restore` wins over `reset`, and `reset` over `clear`.
     *
     * @remarks
     * Only the strongest of the three runs, before the first `beforeEach` of the test.
     *
     * @example
     * ```ts
     * options.mocks; // { clear: true }
     * ```
     *
     * @since 2.0.0
     */

    mocks?: { clear?: boolean; reset?: boolean; restore?: boolean };

    /**
     * The snapshots of the spec's snapshot file, by key, which `toMatchSnapshot` compares against.
     *
     * @example
     * ```ts
     * options.snapshots; // { 'math > adds 1': '3' }
     * ```
     *
     * @since 2.0.0
     */

    snapshots?: Record<string, string>;

    /**
     * Whether a snapshot that does not match is rewritten instead of failing the test, as `-u` asks.
     *
     * @example
     * ```ts
     * options.updateSnapshot; // true for xjet -u
     * ```
     *
     * @since 2.0.0
     */

    updateSnapshot?: boolean;

    /**
     * Whether the run collects coverage, which makes the suite send the counters of the coverage global before `done`.
     *
     * @remarks
     * The global is only read when the run asks for it,
     * so a suite that runs inside an instrumented test, as xJet's own specs do, never sends counters that are not its own.
     *
     * @example
     * ```ts
     * options.coverage; // true for xjet --coverage
     * ```
     *
     * @since 2.0.0
     */

    coverage?: boolean;

    /**
     * Whether the run is being debugged, which turns the timeouts of tests and hooks off.
     *
     * @remarks
     * A test paused at a breakpoint would otherwise fail on its timeout while the debugger holds it.
     * The wait for the timers that a suite leaves running keeps its limit, so a forgotten interval still ends the suite.
     *
     * @example
     * ```ts
     * options.debug; // true for xjet --debug
     * ```
     *
     * @since 2.0.0
     */

    debug?: boolean;
}
