/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { NodeInterface, RuntimeOptionsInterface, TestNodeInterface } from '@runtime/interfaces/suite.interface';
import type { BlockType, DescribeNodeInterface, FlagsInterface, HookInterface } from '@runtime/interfaces/suite.interface';
import type { CoverageFileInterface, ErrorPayloadInterface, EventType } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { each } from '@runtime/components/each.component';
import { encodeEvent } from '@components/protocol.component';
import { SnapshotService } from '@runtime/services/snapshot.service';
import { resetAssertions, verifyAssertions } from '@remotex-labs/xjet-expect';
import { timeoutError, toPayload } from '@runtime/components/error.component';
import { EventKind, LogLevel, TestStatus } from '@constants/protocol.constant';
import { clearAllMocks, resetAllMocks, restoreAllMocks } from '@runtime/states/mock.state';

/**
 * The flags that cannot be combined with each flag.
 *
 * @remarks
 * Choosing a flag throws when the chain already holds one of the flags listed for it.
 * `only` combines with `failing` and with `todo`.
 *
 * @since 2.0.0
 */

const CONFLICTS: Record<keyof FlagsInterface, Array<keyof FlagsInterface>> = {
    skip: [ 'only', 'todo', 'failing' ], only: [ 'skip' ], todo: [ 'skip', 'failing' ], failing: [ 'skip', 'todo' ]
};

/**
 * Collects the tests of one spec, runs them, and sends every result as an event of the protocol.
 *
 * @remarks
 * Loading the spec declares its tree, where each node gets the id that its events carry.
 * {@link SuiteService.run} then walks the tree in order:
 * every node sends `start` when it begins and `end` when it ends, so a crash keeps the results so far.
 * An exception never stops the suite.
 * A failing test or hook fails its node, an error while the spec loads goes into `done`,
 * and `coverage` and `done` are always sent last.
 *
 * @example
 * ```ts
 * const suite = new SuiteService({ suite: 1, timeout: 5000, file: '/app/a.spec.js', offset: 0 }, dispatch);
 * Object.assign(globalThis, suite.globals());
 * await suite.run(() => require('/app/a.spec.js'));
 * ```
 *
 * @since 2.0.0
 */

export class SuiteService {
    /**
     * The root of the tree, which the spec declares into and which sends no events of its own.
     *
     * @remarks
     * A hook that the spec declares outside any `describe` lands on the root and applies to every test.
     *
     * @example
     * ```ts
     * await suite.run(() => spec());
     * suite.root.children; // the top-level tests and describe blocks of the spec
     * ```
     *
     * @since 2.0.0
     */

    readonly root: DescribeNodeInterface;

    /**
     * The snapshots of the suite, which `toMatchSnapshot` and `toMatchInlineSnapshot` compare against.
     *
     * @example
     * ```ts
     * suite.snapshots.match(suite.testName(), value);
     * ```
     *
     * @since 2.0.0
     */

    readonly snapshots: SnapshotService;

    /**
     * The `describe` that declarations go into while its body runs.
     *
     * @since 2.0.0
     */

    private current: DescribeNodeInterface;

    /**
     * The id of the node that is running, which logs carry, `0` outside any node.
     *
     * @since 2.0.0
     */

    private running = 0;

    /**
     * The errors of the test that is running, which a stray async error joins, absent between tests.
     *
     * @since 2.0.0
     */

    private errors?: Array<ErrorPayloadInterface>;

    /**
     * The full names of the tests that did not pass, or did not run.
     *
     * @remarks
     * Their snapshots were only unchecked, so they never count as obsolete.
     *
     * @since 2.0.0
     */

    private readonly unfinished: Array<string> = [];

    /**
     * The test that is running, absent between tests.
     *
     * @since 2.0.0
     */

    private test?: TestNodeInterface;

    /**
     * Whether a node of the tree is marked `.only`, which leaves out every test outside such a node.
     *
     * @since 2.0.0
     */

    private only = false;

    /**
     * The last id given to a node.
     *
     * @since 2.0.0
     */

    private ids = 0;

    /**
     * The pattern that the full name of a test must match, from `filter`.
     *
     * @since 2.0.0
     */

    private filter?: RegExp;

    /**
     * The seeded generator that orders the children, absent without a seed.
     *
     * @since 2.0.0
     */

    private random?: () => number;

    /**
     * Whether a test failed with `bail` on, which stops every test after it.
     *
     * @since 2.0.0
     */

    private bailed = false;

    /**
     * The timer functions of the environment, kept before a spec can replace them with fake timers.
     *
     * @remarks
     * They are bound, since a browser rejects a timer function that is called without its global.
     *
     * @since 2.0.0
     */

    private readonly timers = { setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) };

    /**
     * Creates the runtime of one suite.
     *
     * @param options - The suite id, the default timeout, and where the spec sits in the script
     * @param dispatch - Receives the bytes of every event
     *
     * @remarks
     * It creates the empty root and captures the timer functions of the environment.
     * Nothing is declared or sent until {@link SuiteService.run} loads the spec.
     *
     * @example
     * ```ts
     * const suite = new SuiteService({ suite: 1, timeout: 5000, file: '/app/a.spec.js', offset: 0 }, dispatch);
     * ```
     *
     * @since 2.0.0
     */

    constructor(private readonly options: RuntimeOptionsInterface, private readonly dispatch: (data: Uint8Array) => void) {
        this.snapshots = new SnapshotService(options.snapshots, options.updateSnapshot);
        this.root = this.current = { id: 0, name: '', flags: {}, location: [ 0, 0 ], children: [], hooks: { beforeAll: [], afterAll: [], beforeEach: [], afterEach: [] } };
    }

    /**
     * Returns the globals that a spec declares its tests with.
     *
     * @returns `describe`, `test`, `it`, and the four hooks, with `.skip`, `.only`, `.todo`, `.failing`, and `.each`
     *
     * @remarks
     * `describe` takes `.skip` and `.only` only, and a flag that clashes with one already chosen throws.
     *
     * @example
     * ```ts
     * Object.assign(globalThis, suite.globals());
     * test.only.each([ 1, 2 ])('reads %d', n => {});
     * ```
     *
     * @since 2.0.0
     */

    globals(): Record<string, unknown> {
        const hook = (type: keyof DescribeNodeInterface['hooks']) => (fn: BlockType, timeout?: number): void => {
            this.collecting(type);
            this.current.hooks[type].push({ fn, timeout: timeout ?? this.options.timeout });
        };

        return {
            test: this.api(false),
            it: this.api(false),
            describe: this.api(true),
            beforeAll: hook('beforeAll'),
            afterAll: hook('afterAll'),
            beforeEach: hook('beforeEach'),
            afterEach: hook('afterEach')
        };
    }

    /**
     * Sends a console call as a `log` event of the node that is running.
     *
     * @param level - The level of the console method
     * @param message - The formatted message
     *
     * @remarks
     * The event carries the id of the node that is running, or `0` outside any node,
     * and the place in the spec that made the call, `[ 0, 0 ]` when the stack holds no frame of the spec.
     *
     * @example
     * ```ts
     * suite.log(LogLevel.Info, 'value is 42');
     * ```
     *
     * @since 2.0.0
     */

    log(level: LogLevel, message: string): void {
        const [ line, column ] = this.callSite();
        this.emit({ kind: EventKind.Log, suite: this.options.suite, id: this.running, level, line, column, message });
    }

    /**
     * Loads the spec, runs every test, and sends the results.
     *
     * @param collect - Loads the spec, which declares its tests, and may return a promise for an ES module
     * @returns A promise that resolves after `done` is sent, and never rejects
     *
     * @remarks
     * An error goes into `done` when it happens while the spec loads, outside any test,
     * or in a stray promise after its test ended.
     * A stray error during a test fails that test.
     * A spec that declares no test, counting the tests inside its describe blocks, also ends with an error in `done`.
 * A describe block without a test is reported as a warning at its own line, so a forgotten body does not pass unseen.
     * After the last test, the suite waits while its timers are pending, so an error that a test left behind lands here.
     * When the run collects coverage, the counters of the coverage global go out in `coverage` before `done`.
     *
     * @example
     * ```ts
     * await suite.run(() => import(url));
     * ```
     *
     * @since 2.0.0
     */

    async run(collect: () => unknown): Promise<void> {
        const start = performance.now();
        const errors: Array<ErrorPayloadInterface> = [];
        const host = (<{ process?: NodeJS.Process }> globalThis).process;
        const onError = (error: unknown): unknown => (this.errors ?? errors).push(toPayload(error));
        const baseline = pendingTimers(host);
        host?.on?.('uncaughtException', onError);
        host?.on?.('unhandledRejection', onError);

        try {
            await collect();
            if (this.countTests(this.root) === 0) throw new Error('The suite does not declare any test.');
            for (const node of this.emptyDescribes(this.root)) {
                const [ line, column ] = node.location;
                const message = `The describe "${ this.namesOf(node).join(' > ') }" declares no test.`;
                this.emit({ kind: EventKind.Log, suite: this.options.suite, id: 0, level: LogLevel.Warn, line, column, message });
            }

            this.only = this.hasOnly(this.root);
            this.filter = this.options.filter === undefined ? undefined : new RegExp(this.options.filter);
            this.random = this.options.seed === undefined ? undefined : seeded(this.options.seed);
            await this.visit(this.root, [], errors);
            await this.settle(host, baseline);
        } catch (error) {
            errors.push(toPayload(error));
        } finally {
            host?.off?.('uncaughtException', onError);
            host?.off?.('unhandledRejection', onError);

            const coverage = (<{ __xJetCoverage?: Record<string, Omit<CoverageFileInterface, 'path'>> }> <unknown> globalThis).__xJetCoverage;
            if (this.options.coverage && coverage) {
                this.emit({ kind: EventKind.Coverage, suite: this.options.suite, files: Object.entries(coverage).map(([ path, counts ]) => ({ path, ...counts })) });
            }
            const { entries, inline } = this.snapshots;
            const obsolete = errors.length ? [] : this.snapshots.obsolete(this.unfinished);
            if (entries.length || inline.length || obsolete.length) this.emit({ kind: EventKind.Snapshot, suite: this.options.suite, entries, inline, obsolete });
            this.emit({ kind: EventKind.Done, suite: this.options.suite, duration: performance.now() - start, errors });
        }
    }

    /**
     * Returns the full name of the running test, its `describe` blocks and its own name joined with ` > `.
     *
     * @returns The name, empty between tests
     *
     * @remarks
     * Snapshots take it as the start of their key.
     *
     * @example
     * ```ts
     * suite.testName(); // 'math > adds'
     * ```
     *
     * @since 2.0.0
     */

    testName(): string {
        return this.namesOf(this.test).join(' > ');
    }

    /**
     * Finds where the spec made the call that is running, in the lines of the spec bundle.
     *
     * @returns The line and column, `[ 0, 0 ]` when no frame of the spec is on the stack
     *
     * @remarks
     * The first frame of the spec file below the runtime lines is the call.
     * The offset of the spec in the script comes off the line, so the result points into the spec bundle.
     * Inline snapshots take it as the place of their call.
     *
     * @example
     * ```ts
     * suite.callSite(); // [ 40, 19 ]
     * ```
     *
     * @since 2.0.0
     */

    callSite(): [ number, number ] {
        for (const frame of (new Error().stack ?? '').split('\n')) {
            const match = frame.includes(this.options.file) ? /:(\d+):(\d+)\)?$/.exec(frame) : null;
            if (match && Number(match[1]) > this.options.offset) return [ Number(match[1]) - this.options.offset, Number(match[2]) ];
        }

        return [ 0, 0 ];
    }

    /**
     * Waits after the last test while the suite still has timers pending, so an error that they throw lands in this suite.
     *
     * @param host - The `process` of the environment, absent in an environment without one
     * @param baseline - The timers that were pending before the suite loaded, which are not its own
     *
     * @remarks
     * The wait ends once the timers of the suite are gone, or after the test timeout.
     * An error that a timer throws meanwhile goes into `done` and fails the suite, mapped to its source like any other.
     * Timers that are still pending at the end are reported as a warning, since they hold on to work that never finished.
     * Without `process`, as in a remote environment, only one timer turn is waited.
     *
     * @since 2.0.0
     */

    private async settle(host: NodeJS.Process | undefined, baseline: number): Promise<void> {
        const deadline = performance.now() + this.options.timeout;
        do await new Promise(resolve => this.timers.setTimeout(resolve, 10));
        while (pendingTimers(host) > baseline && performance.now() < deadline);

        const left = pendingTimers(host) - baseline;
        if (left > 0) this.log(LogLevel.Warn, `The suite left ${ left } timer${ left === 1 ? '' : 's' } running after its last test.`);
    }

    /**
     * Builds the declaration function of tests or `describe` blocks with a set of flags.
     *
     * @param describe - Whether it declares `describe` blocks
     * @param flags - The flags chosen so far
     * @returns The function, with `.each` and a getter for each flag that it takes
     *
     * @remarks
     * Each flag getter returns a new declaration function with that flag added,
     * so flags chain, as in `test.only.failing`.
     * A `describe` takes only `skip` and `only`, and a test also takes `todo` and `failing`.
     * A flag getter throws when its flag clashes with one already chosen.
     *
     * @since 2.0.0
     */

    private api(describe: boolean, flags: FlagsInterface = {}): unknown {
        const declare = (name: string, fn?: BlockType, args: Array<unknown> = [], timeout?: number): void => {
            if (describe) this.addDescribe(name, fn!, args, flags);
            else this.addTest(name, fn, args, timeout, flags);
        };

        const api = Object.assign((name: string, fn?: BlockType, timeout?: number): void => declare(name, fn, [], timeout), {
            each: (...cases: Array<unknown>): unknown => each(declare, ...cases)
        });

        for (const flag of describe ? <const> [ 'skip', 'only' ] : <const> [ 'skip', 'only', 'todo', 'failing' ]) {
            Object.defineProperty(api, flag, {
                get: (): unknown => {
                    const clash = CONFLICTS[flag].find(other => flags[other]);
                    if (clash) throw new Error(`.${ flag } cannot be combined with .${ clash }.`);

                    return this.api(describe, { ...flags, [flag]: true });
                }
            });
        }

        return api;
    }

    /**
     * Declares a test in the current `describe`.
     *
     * @param name - The name
     * @param fn - The body, absent for a `todo`
     * @param args - The arguments of the body
     * @param timeout - The timeout, the default when absent
     * @param flags - The flags
     *
     * @throws Error - When a test is running
     *
     * @remarks
     * A test without a body is marked `todo` even when it was declared without `.todo`.
     *
     * @since 2.0.0
     */

    private addTest(name: string, fn: BlockType | undefined, args: Array<unknown>, timeout: number | undefined, flags: FlagsInterface): void {
        this.collecting('test');
        this.current.children.push(<TestNodeInterface> {
            ...this.node(name, { ...flags, todo: flags.todo || !fn }), fn, args, timeout: timeout ?? this.options.timeout
        });
    }

    /**
     * Declares a `describe` in the current one, and runs its body to declare what it holds.
     *
     * @param name - The name
     * @param fn - The body, which must not return a promise
     * @param args - The arguments of the body
     * @param flags - The flags
     *
     * @throws Error - When a test is running, or when the body returns a promise
     *
     * @remarks
     * The `describe` becomes the current one while its body runs, so the declarations in the body go into it.
     * The previous `describe` becomes current again even when the body throws.
     *
     * @since 2.0.0
     */

    private addDescribe(name: string, fn: BlockType, args: Array<unknown>, flags: FlagsInterface): void {
        this.collecting('describe');
        const node: DescribeNodeInterface = { ...this.node(name, flags), children: [], hooks: { beforeAll: [], afterAll: [], beforeEach: [], afterEach: [] } };
        const parent = this.current;
        parent.children.push(node);
        this.current = node;

        try {
            const result = <Promise<unknown> | undefined> fn(...args);
            if (typeof result?.then === 'function') throw new Error(`The body of describe "${ node.name }" returned a promise, but it must be synchronous.`);
        } finally {
            this.current = parent;
        }
    }

    /**
     * Builds the fields that every node has, with its new id and the place it was declared.
     *
     * @param name - The name
     * @param flags - The flags
     * @returns The fields
     *
     * @remarks
     * Ids count up from `1` in the order of declaration, and the parent is the current `describe`.
     *
     * @since 2.0.0
     */

    private node(name: string, flags: FlagsInterface): NodeInterface {
        return { id: ++this.ids, name: String(name), parent: this.current, flags, location: this.callSite() };
    }

    /**
     * Throws when a test, `describe`, or hook is declared inside a running test.
     *
     * @param what - What was declared
     *
     * @throws Error - When a test is running
     *
     * @remarks
     * The errors of the running test exist only while it runs, so they mark that a test is running.
     *
     * @since 2.0.0
     */

    private collecting(what: string): void {
        if (this.errors) throw new Error(`A ${ what } cannot be declared inside a running test.`);
    }

    /**
     * Sends an event through `dispatch`.
     *
     * @param event - The event
     *
     * @remarks
     * It encodes the event into the bytes of the protocol before it hands them over.
     *
     * @since 2.0.0
     */

    private emit(event: EventType): void {
        this.dispatch(encodeEvent(event));
    }

    /**
     * Sends the `start` of a node.
     *
     * @param node - The node
     * @param describe - Whether it is a `describe`
     *
     * @remarks
     * The event carries the flags as `0` or `1`, the id of the parent, and the place of the declaration.
     *
     * @since 2.0.0
     */

    private start(node: NodeInterface, describe: boolean): void {
        const { skip, only, todo, failing } = node.flags;
        this.emit({
            kind: EventKind.Start,
            suite: this.options.suite,
            id: node.id,
            parent: node.parent?.id ?? 0,
            describe: +describe,
            skip: +!!skip,
            only: +!!only,
            todo: +!!todo,
            failing: +!!failing,
            line: node.location[0],
            column: node.location[1],
            name: node.name
        });
    }

    /**
     * Sends the `end` of a node.
     *
     * @param node - The node
     * @param status - Its result
     * @param start - When it started, from `performance.now()`
     * @param errors - The errors that failed it
     *
     * @remarks
     * The duration runs from `start` to the moment the event is sent.
     * A test that did not pass joins the unfinished tests, whose snapshots never count as obsolete.
     *
     * @since 2.0.0
     */

    private end(node: NodeInterface, status: TestStatus, start: number, errors: Array<ErrorPayloadInterface>): void {
        if (!('children' in node) && status !== TestStatus.Passed) this.unfinished.push(this.namesOf(node).join(' > '));
        this.emit({ kind: EventKind.End, suite: this.options.suite, id: node.id, status, duration: performance.now() - start, errors });
    }

    /**
     * Counts the tests inside a describe block, at any depth.
     *
     * @param node - The describe block
     * @returns The number of tests, `test.todo` and skipped tests included
     *
     * @remarks
     * The run checks the root after the spec loads, so a spec whose describe blocks are all empty fails like one without any.
     *
     * @since 2.0.0
     */

    private countTests(node: DescribeNodeInterface): number {
        return node.children.reduce((count, child) => count + ('children' in child ? this.countTests(child) : 1), 0);
    }

    /**
     * Lists the describe blocks that hold no test at any depth, outermost first.
     *
     * @param node - The describe block to search
     * @returns The empty blocks, without the empty blocks inside them
     *
     * @remarks
     * Only the outermost empty block is listed, so one forgotten body does not warn once for each block inside it.
     *
     * @since 2.0.0
     */

    private emptyDescribes(node: DescribeNodeInterface): Array<DescribeNodeInterface> {
        return node.children.flatMap(child => !('children' in child) ? [] : this.countTests(child) === 0 ? [ child ] : this.emptyDescribes(child));
    }

    /**
     * Lists the names of a node and of the describe blocks around it.
     *
     * @param node - The node, absent outside a test
     * @returns The names, outermost first, without the root
     *
     * @remarks
     * Joined with ` > `, they make the full name that `--filter` matches and that snapshot keys start with.
     *
     * @since 2.0.0
     */

    private namesOf(node?: NodeInterface): Array<string> {
        const names: Array<string> = [];
        for (let at = node; at && at !== this.root; at = at.parent) names.unshift(at.name);

        return names;
    }

    /**
     * Tells whether a node or anything inside it is marked `.only`.
     *
     * @param node - The node
     * @returns Whether it is
     *
     * @remarks
     * The run checks the root once after the spec loads,
     * and a match turns on the `.only` selection for the whole suite.
     *
     * @since 2.0.0
     */

    private hasOnly(node: DescribeNodeInterface | TestNodeInterface): boolean {
        return Boolean(node.flags.only) || ('children' in node && node.children.some(child => this.hasOnly(child)));
    }

    /**
     * Tells whether a test runs, which leaves out `skip`, `todo`,
     * and every test outside `.only` when one is marked.
     *
     * @param test - The test
     * @returns Whether it runs
     *
     * @remarks
     * A `skip` on any `describe` around the test leaves it out, and an `only` on one selects it.
     * With `filter` or `exact`, a test runs only when its full name matches the pattern,
     * or its names start with one of the paths.
     *
     * @since 2.0.0
     */

    private selected(test: TestNodeInterface): boolean {
        let only = Boolean(test.flags.only);
        for (let at = test.parent; at; at = at.parent) {
            if (at.flags.skip) return false;
            only ||= Boolean(at.flags.only);
        }

        if (test.flags.skip || test.flags.todo || (this.only && !only)) return false;
        if (!this.filter && !this.options.exact?.length) return true;

        const names = this.namesOf(test);

        return Boolean(this.filter?.test(names.join(' > '))) || (this.options.exact ?? []).some(path => path.every((name, index) => names[index] === name));
    }

    /**
     * Returns the children of a `describe` in the order that the seed of the run fixes.
     *
     * @param children - The children in the order of their declaration
     * @returns A shuffled copy
     *
     * @remarks
     * A Fisher-Yates shuffle with the seeded generator, so the same seed gives the same order on every run.
     *
     * @since 2.0.0
     */

    private shuffle<T>(children: Array<T>): Array<T> {
        const order = [ ...children ];
        for (let index = order.length - 1; index > 0; index--) {
            const other = Math.floor(this.random!() * (index + 1));
            [ order[index], order[other] ] = [ order[other], order[index] ];
        }

        return order;
    }

    /**
     * Runs a node and everything inside it.
     *
     * @param node - The node
     * @param inherited - The errors of a `beforeAll` above, which fail every test below without running it
     * @param rootErrors - Where the errors of the root's own hooks go, since the root sends no `end`
     *
     * @remarks
     * A `describe` with no test to run sends `start` and `end` for everything inside as skipped,
     * and runs none of its hooks.
     * The errors of a `beforeAll` go to every test below,
     * and the `end` of the `describe` carries only those of `afterAll`,
     * so a reporter never shows one error twice, while the `describe` still fails for either.
     * With a seed, the children run in an order that the seed fixes,
     * and after a failure with `bail` nothing more starts.
     *
     * @since 2.0.0
     */

    private async visit(node: DescribeNodeInterface | TestNodeInterface, inherited: Array<ErrorPayloadInterface>, rootErrors: Array<ErrorPayloadInterface>): Promise<void> {
        const start = performance.now();
        const isRoot = node === this.root;
        this.running = node.id;
        if (!isRoot) this.start(node, 'children' in node);
        if (!('children' in node)) return this.runTest(node, inherited, start);

        const active = this.active(node);
        const setup: Array<ErrorPayloadInterface> = [];
        const errors = isRoot ? rootErrors : [];
        if (active && !inherited.length) await this.hooks(node.hooks.beforeAll, setup, 'beforeAll', true);
        for (const child of this.random ? this.shuffle(node.children) : node.children) {
            if (this.bailed) break;
            await this.visit(child, inherited.length ? inherited : setup, rootErrors);
        }

        if (active && !inherited.length) await this.hooks(node.hooks.afterAll, errors, 'afterAll', false);

        this.running = node.parent?.id ?? 0;
        if (!isRoot) this.end(node, !active ? TestStatus.Skipped : setup.length || errors.length ? TestStatus.Failed : TestStatus.Passed, start, errors);
    }

    /**
     * Tells whether a `describe` holds a test that runs.
     *
     * @param node - The `describe`
     * @returns Whether it does
     *
     * @remarks
     * It searches every level below, so a `describe` that holds only an inactive `describe` is inactive too.
     *
     * @since 2.0.0
     */

    private active(node: DescribeNodeInterface): boolean {
        return node.children.some(child => ('children' in child ? this.active(child) : this.selected(child)));
    }

    /**
     * Runs one test with the `beforeEach` and `afterEach` hooks of every `describe` around it.
     *
     * @param test - The test
     * @param inherited - The errors of a `beforeAll` above, which fail the test without running it
     * @param start - When it started
     *
     * @remarks
     * The mock options act on every mock before the first `beforeEach`, and the assertion count starts over.
     * A failing `beforeEach` stops the hooks after it and the test, while every `afterEach` still runs.
     * A `.failing` test passes when it fails, and fails when it passes.
     * A failure with `bail` on stops every test after this one.
     *
     * @since 2.0.0
     */

    private async runTest(test: TestNodeInterface, inherited: Array<ErrorPayloadInterface>, start: number): Promise<void> {
        if (!this.selected(test)) return this.end(test, test.flags.todo ? TestStatus.Todo : TestStatus.Skipped, start, []);
        if (inherited.length) return this.end(test, TestStatus.Failed, start, inherited);

        const errors: Array<ErrorPayloadInterface> = this.errors = [];
        this.test = test;
        const chain: Array<DescribeNodeInterface> = [];
        for (let at = test.parent; at; at = at.parent) chain.unshift(at);

        const { clear, reset, restore } = this.options.mocks ?? {};
        if (restore) restoreAllMocks();
        else if (reset) resetAllMocks();
        else if (clear) clearAllMocks();

        resetAssertions();
        await this.hooks(chain.flatMap(node => node.hooks.beforeEach), errors, 'beforeEach', true);
        if (!errors.length) {
            try {
                await this.block(test.fn!, test.args, test.timeout, 'test');
                verifyAssertions();
            } catch (error) {
                errors.push(toPayload(error));
            }
        }

        await this.hooks(chain.reverse().flatMap(node => node.hooks.afterEach), errors, 'afterEach', false);
        this.errors = undefined;
        this.test = undefined;

        if (test.flags.failing) {
            const failed = errors.length > 0;
            errors.length = 0;
            if (!failed) errors.push({ name: 'FailingError', message: 'The test is marked .failing, but it passed.', stack: '' });
        }

        this.bailed ||= Boolean(this.options.bail && errors.length);
        this.end(test, errors.length ? TestStatus.Failed : TestStatus.Passed, start, errors);
    }

    /**
     * Runs a list of hooks in order.
     *
     * @param hooks - The hooks
     * @param errors - Receives the error of each hook that fails
     * @param what - The kind of hook, for the timeout message
     * @param stop - Whether the first failure stops the rest
     *
     * @remarks
     * The `before` hooks stop at the first failure, while the `after` hooks all run so each can clean up.
     *
     * @since 2.0.0
     */

    private async hooks(hooks: Array<HookInterface>, errors: Array<ErrorPayloadInterface>, what: string, stop: boolean): Promise<void> {
        for (const hook of hooks) {
            try {
                await this.block(hook.fn, [], hook.timeout, `${ what } hook`);
            } catch (error) {
                errors.push(toPayload(error));
                if (stop) return;
            }
        }
    }

    /**
     * Runs one body within its timeout.
     *
     * @param fn - The body
     * @param args - Its arguments
     * @param timeout - How long it may run, in milliseconds
     * @param what - What it is, for the timeout message
     * @returns A promise that resolves when the body ends, and rejects with its error or on the timeout
     *
     * @remarks
     * A body that declares one more parameter than its arguments takes a `done` callback, which ends it.
     * Calling `done` with an error rejects, and so does a body that throws or returns a promise that rejects.
     * The timeout runs on the timer functions captured at construction, so fake timers do not affect it.
     * A debugged run sets no timeout, so a body can stay paused at a breakpoint.
     *
     * @since 2.0.0
     */

    private async block(fn: BlockType, args: Array<unknown>, timeout: number, what: string): Promise<void> {
        let timer: ReturnType<typeof setTimeout> | undefined;

        try {
            await new Promise<void>((resolve, reject) => {
                if (!this.options.debug) timer = this.timers.setTimeout(() => reject(timeoutError(timeout, what)), timeout);
                if (fn.length > args.length) return void fn(...args, (error?: unknown) => (error ? reject(error) : resolve()));

                Promise.resolve(fn(...args)).then(() => resolve(), reject);
            });
        } finally {
            this.timers.clearTimeout(timer);
        }
    }
}

/**
 * Creates a generator of numbers in `[0, 1)` that the same seed always repeats.
 *
 * @param seed - The seed
 * @returns The generator
 *
 * @remarks
 * Mulberry32, small and with a full 32-bit period, which is plenty for ordering tests.
 *
 * @example
 * ```ts
 * seeded(42)(); // the same number on every run
 * ```
 *
 * @since 2.0.0
 */

function seeded(seed: number): () => number {
    let state = seed >>> 0;

    return (): number => {
        state = (state + 0x6D2B79F5) >>> 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;

        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Counts the timers and immediates that keep an environment busy.
 *
 * @param host - The `process` of the environment, absent in an environment without one
 * @returns The count, `0` without `process`
 *
 * @remarks
 * Node.js reports them through `process.getActiveResourcesInfo()`, and a timer that was unreferenced is not among them.
 *
 * @since 2.0.0
 */

function pendingTimers(host: NodeJS.Process | undefined): number {
    return host?.getActiveResourcesInfo?.().filter(name => name === 'Timeout' || name === 'Immediate').length ?? 0;
}
