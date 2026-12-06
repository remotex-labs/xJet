/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface, WorkerEventType, WorkerOptionsInterface } from '@interfaces/events.interface';
import type { BlockType, DescribeNodeInterface, FlagsInterface, HookInterface, HooksInterface, TestNodeInterface } from '@runtime/interfaces/suite.interface';

/**
 * Imports
 */

import { real } from '@runtime/timers/timers';
import { unstubAll } from '@runtime/mock/stub';
import { MockState } from '@runtime/mock/mock.state';
import { each } from '@runtime/components/each.component';
import { callSite } from '@runtime/components/location.component';
import { resetAssertions, verifyAssertions } from '@remotex-labs/xjet-expect';
import { TimeoutError, toPayload } from '@runtime/components/error.component';

/**
 * The root describe of the suite, which collects everything declared at the top level.
 *
 * @since 2.0.0
 */

export const root: DescribeNodeInterface = createDescribe('', undefined, {});

/**
 * The describe that `describe`, `test`, and the hooks register into while the script runs.
 *
 * @since 2.0.0
 */

let current: DescribeNodeInterface = root;

/**
 * The errors of the test that is running, or `undefined` between tests.
 *
 * @remarks
 * Uncaught errors and unhandled rejections land here while a test runs, so they fail that test.
 *
 * @since 2.0.0
 */

let testErrors: Array<ErrorPayloadInterface> | undefined;

/**
 * The full name of the test or describe that is running, read by the log capture.
 *
 * @since 2.0.0
 */

export let runningPath: Array<string> = [];

/**
 * The default timeout of tests and hooks, set from the worker options.
 *
 * @since 2.0.0
 */

let defaultTimeout = 5000;

/**
 * Creates an empty describe node.
 *
 * @param name - The describe name
 * @param parent - The enclosing describe
 * @param flags - The modifiers
 * @returns The node
 *
 * @since 2.0.0
 */

function createDescribe(name: string, parent: DescribeNodeInterface | undefined, flags: FlagsInterface): DescribeNodeInterface {
    return { kind: 'describe', name, parent, flags, children: [], hooks: { beforeAll: [], afterAll: [], beforeEach: [], afterEach: [] } };
}

/**
 * Throws when a describe, test, or hook is registered while a test is running.
 *
 * @param what - The kind of registration, for the message
 *
 * @throws Error - When a test is running
 *
 * @since 2.0.0
 */

function ensureCollecting(what: string): void {
    if (testErrors) throw new Error(`A ${ what } cannot be declared inside a running test.`);
}

/**
 * Registers a test in the current describe.
 *
 * @param name - The test name
 * @param fn - The test body, `undefined` for a todo
 * @param args - The arguments of an `.each` case
 * @param timeout - The timeout, or `undefined` for the default
 * @param flags - The modifiers
 *
 * @since 2.0.0
 */

function addTest(name: string, fn: BlockType | undefined, args: Array<unknown>, timeout: number | undefined, flags: FlagsInterface): void {
    ensureCollecting('test');
    const todo = flags.todo || !fn;
    current.children.push({
        kind: 'test',
        name: String(name),
        parent: current,
        fn,
        args,
        timeout: timeout ?? defaultTimeout,
        flags: { ...flags, todo },
        location: callSite()
    });
}

/**
 * Registers a describe and runs its body to collect what it contains.
 *
 * @param name - The describe name
 * @param fn - The describe body
 * @param args - The arguments of an `.each` case
 * @param flags - The modifiers
 *
 * @throws Error - When the body returns a promise, since a describe body must be synchronous
 *
 * @since 2.0.0
 */

function addDescribe(name: string, fn: BlockType, args: Array<unknown>, flags: FlagsInterface): void {
    ensureCollecting('describe');
    const node = createDescribe(String(name), current, flags);
    current.children.push(node);

    const parent = current;
    current = node;
    try {
        const result = fn.call({}, ...args);
        if (result && typeof (<Promise<unknown>> result).then === 'function') {
            throw new Error(`The body of describe "${ node.name }" returned a promise. Describe bodies must be synchronous.`);
        }
    } finally {
        current = parent;
    }
}

/**
 * Checks that two modifiers are not combined.
 *
 * @param flags - The modifiers so far
 * @param next - The modifier being added
 *
 * @throws Error - When the combination makes no sense, such as `.skip.only`
 *
 * @since 2.0.0
 */

function combine(flags: FlagsInterface, next: keyof FlagsInterface): FlagsInterface {
    const conflicts: Record<keyof FlagsInterface, Array<keyof FlagsInterface>> = {
        skip: [ 'only', 'todo', 'failing' ], only: [ 'skip' ], todo: [ 'skip', 'failing' ], failing: [ 'skip', 'todo' ]
    };

    const clash = conflicts[next].find(flag => flags[flag]);
    if (clash) throw new Error(`.${ next } cannot be combined with .${ clash }.`);

    return { ...flags, [next]: true };
}

/**
 * Builds the `test` and `it` function for a set of modifiers.
 *
 * @param flags - The modifiers that the chain has set so far
 * @returns A callable that registers a test, with `.each`, `.skip`, `.only`, `.todo`, and `.failing`
 *
 * @remarks
 * Each modifier returns a new function, so `test.skip` never changes `test` itself,
 * and a modifier before `.each` applies to every case.
 *
 * @since 2.0.0
 */

export function createTestApi(flags: FlagsInterface = {}): unknown {
    const api = (name: string, fn?: BlockType, timeout?: number): void => addTest(name, fn, [], timeout, flags);
    api.each = (...cases: Array<unknown>): unknown => each((name, fn, args, timeout) => addTest(name, fn, args, timeout, flags), ...cases);

    for (const flag of [ 'skip', 'only', 'todo', 'failing' ] as const) {
        Object.defineProperty(api, flag, { get: () => createTestApi(combine(flags, flag)) });
    }

    return api;
}

/**
 * Builds the `describe` function for a set of modifiers.
 *
 * @param flags - The modifiers that the chain has set so far
 * @returns A callable that registers a describe, with `.each`, `.skip`, and `.only`
 *
 * @since 2.0.0
 */

export function createDescribeApi(flags: FlagsInterface = {}): unknown {
    const api = (name: string, fn: BlockType): void => addDescribe(name, fn, [], flags);
    api.each = (...cases: Array<unknown>): unknown => each((name, fn, args) => addDescribe(name, fn, args, flags), ...cases);

    for (const flag of [ 'skip', 'only' ] as const) {
        Object.defineProperty(api, flag, { get: () => createDescribeApi(combine(flags, flag)) });
    }

    return api;
}

/**
 * Builds a hook registration function.
 *
 * @param type - The hook list to add to
 * @returns A function that takes the hook body and an optional timeout
 *
 * @since 2.0.0
 */

export function createHookApi(type: keyof HooksInterface): (fn: BlockType, timeout?: number) => void {
    return (fn: BlockType, timeout?: number): void => {
        ensureCollecting(type);
        current.hooks[type].push({ fn, timeout: timeout ?? defaultTimeout });
    };
}

/**
 * Records an error that happened outside the code that a test awaited.
 *
 * @param error - The uncaught error or the rejection reason
 * @returns `true` when a running test took the error, `false` when it belongs to the suite
 *
 * @since 2.0.0
 */

export function attributeError(error: unknown): boolean {
    if (!testErrors) return false;
    testErrors.push(toPayload(error));

    return true;
}

/**
 * Runs a test or hook body with its timeout.
 *
 * @param fn - The body
 * @param args - The arguments of an `.each` case
 * @param timeout - The timeout in milliseconds
 * @param what - What is running, for the timeout message
 * @returns A promise that settles when the body finishes
 *
 * @remarks
 * A body that declares more parameters than the `.each` case provides takes a `done` callback,
 * and finishes when `done()` is called; `done(error)` fails it.
 * The timeout uses the real `setTimeout`, so fake timers cannot stop it,
 * and an environment without `setTimeout` runs the body without a timeout.
 *
 * @since 2.0.0
 */

function runBlock(fn: BlockType, args: Array<unknown>, timeout: number, what: string): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;

    return new Promise<void>((resolve, reject) => {
        // An environment without timers runs the body without a timeout
        timer = real.setTimeout?.(() => reject(new TimeoutError(timeout, what)), timeout);
        const context = {};

        if (fn.length > args.length) {
            fn.call(context, ...args, (error?: unknown) => error ? reject(error) : resolve());

            return;
        }

        Promise.resolve(fn.call(context, ...args)).then(() => resolve(), reject);
    }).finally(() => real.clearTimeout?.(timer));
}

/**
 * Runs a list of hooks in order and collects their errors.
 *
 * @param hooks - The hooks to run
 * @param errors - The list that receives the errors
 * @param what - The hook kind, for the timeout message
 * @param stopOnError - Whether to stop at the first failing hook
 *
 * @since 2.0.0
 */

async function runHooks(hooks: Array<HookInterface>, errors: Array<ErrorPayloadInterface>, what: string, stopOnError: boolean): Promise<void> {
    for (const hook of hooks) {
        try {
            await runBlock(hook.fn, [], hook.timeout, `${ what } hook`);
        } catch (error) {
            errors.push(toPayload(error));
            if (stopOnError) return;
        }
    }
}

/**
 * Returns the describes from the root down to a node, root first.
 *
 * @param node - The innermost describe
 * @returns The chain of describes
 *
 * @since 2.0.0
 */

function ancestors(node: DescribeNodeInterface): Array<DescribeNodeInterface> {
    const chain: Array<DescribeNodeInterface> = [];
    for (let at: DescribeNodeInterface | undefined = node; at; at = at.parent) chain.unshift(at);

    return chain;
}

/**
 * Returns the names of the describes around a node, outermost first, without the unnamed root.
 *
 * @param node - The innermost describe
 * @returns The names
 *
 * @since 2.0.0
 */

function pathOf(node: DescribeNodeInterface): Array<string> {
    return ancestors(node).slice(1).map(describe => describe.name);
}

/**
 * Creates a seeded random number generator.
 *
 * @param seed - The seed
 * @returns A function that returns numbers in `[0, 1)`
 *
 * @remarks
 * Mulberry32: tiny and fast, and the same seed always gives the same order,
 * so a failure that depends on the order can be reproduced with `--seed`.
 *
 * @since 2.0.0
 */

function random(seed: number): () => number {
    let state = seed >>> 0;

    return (): number => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Runs the collected suite and reports every result through `emit`.
 *
 * @param options - The worker options
 * @param emit - The function that sends an event to the host
 * @returns The errors that happened outside any test
 *
 * @remarks
 * Tests and nested describes run in declaration order, shuffled per describe when a seed is set.
 * A test runs when it is not skipped or a todo, matches a `filter` or `exact` entry when any is set,
 * and is marked or inside a describe marked `.only` when any `.only` exists in the suite.
 *
 * Around each test, the mock cleanup options run, the assertion count resets,
 * the `beforeEach` hooks run from the outermost describe in, and the `afterEach` hooks run back out.
 * A failing `beforeAll` fails every test of its describe without running them.
 *
 * @since 2.0.0
 */

export async function runSuite(options: WorkerOptionsInterface, emit: (event: WorkerEventType) => void): Promise<void> {
    const filters = options.filter.map(pattern => new RegExp(pattern));
    const shuffle = options.seed === undefined ? undefined : random(options.seed);
    const hasOnly = (node: DescribeNodeInterface | TestNodeInterface): boolean =>
        Boolean(node.flags.only) || (node.kind === 'describe' && node.children.some(hasOnly));

    const onlyMode = hasOnly(root);
    let bailed = false;

    const selected = (test: TestNodeInterface): boolean => {
        const chain = ancestors(test.parent);
        if (test.flags.skip || test.flags.todo || chain.some(node => node.flags.skip)) return false;
        if (onlyMode && !test.flags.only && !chain.some(node => node.flags.only)) return false;

        if (filters.length === 0 && options.exact.length === 0) return true;
        const names = [ ...pathOf(test.parent), test.name ];
        const full = names.join(' > ');

        return filters.some(filter => filter.test(full)) || options.exact.some(path => path.every((name, index) => names[index] === name));
    };

    const active = (node: DescribeNodeInterface | TestNodeInterface): boolean =>
        node.kind === 'test' ? selected(node) : node.children.some(active);

    const report = (test: TestNodeInterface, errors: Array<ErrorPayloadInterface>, start: number): void => {
        const failed = errors.length > 0;
        emit({
            kind: 'test',
            path: pathOf(test.parent),
            name: test.name,
            status: failed ? 'failed' : 'passed',
            duration: real.clock() - start,
            errors,
            location: test.location
        });

        if (failed && options.bail) bailed = true;
    };

    const skip = (node: DescribeNodeInterface | TestNodeInterface): void => {
        if (node.kind === 'describe') return node.children.forEach(skip);
        emit({
            kind: 'test',
            path: pathOf(node.parent),
            name: node.name,
            status: node.flags.todo ? 'todo' : 'skipped',
            duration: 0,
            errors: [],
            location: node.location
        });
    };

    const runTest = async (test: TestNodeInterface, inherited: Array<ErrorPayloadInterface>): Promise<void> => {
        if (!selected(test)) return skip(test);

        const start = real.clock();
        runningPath = [ ...pathOf(test.parent), test.name ];
        emit({ kind: 'start', path: pathOf(test.parent), name: test.name });

        if (inherited.length) return report(test, inherited, start);

        const errors: Array<ErrorPayloadInterface> = [];
        const chain = ancestors(test.parent);

        if (options.mocks.restore) restoreAllMocks();
        else if (options.mocks.reset) forEachMock(mock => mock.mockReset());
        else if (options.mocks.clear) forEachMock(mock => mock.mockClear());

        resetAssertions();
        testErrors = errors;
        await runHooks(chain.flatMap(node => node.hooks.beforeEach), errors, 'beforeEach', true);

        if (errors.length === 0) {
            try {
                await runBlock(test.fn!, test.args, test.timeout, 'test');
                verifyAssertions();
            } catch (error) {
                errors.push(toPayload(error));
            }
        }

        await runHooks(chain.reverse().flatMap(node => node.hooks.afterEach), errors, 'afterEach', false);
        testErrors = undefined;

        if (test.flags.failing) {
            const failed = errors.length > 0;
            errors.length = 0;
            if (!failed) errors.push({ name: 'FailingError', message: 'The test is marked .failing, but it passed.' });
        }

        report(test, errors, start);
    };

    const runDescribe = async (node: DescribeNodeInterface, inherited: Array<ErrorPayloadInterface>): Promise<void> => {
        if (!active(node)) return skip(node);

        const errors: Array<ErrorPayloadInterface> = [];
        runningPath = pathOf(node);
        if (!inherited.length) await runHooks(node.hooks.beforeAll, errors, 'beforeAll', true);
        const failed = inherited.length ? inherited : errors;

        const children = [ ...node.children ];
        if (shuffle) {
            for (let i = children.length - 1; i > 0; i--) {
                const j = Math.floor(shuffle() * (i + 1));
                [ children[i], children[j] ] = [ children[j], children[i] ];
            }
        }

        for (const child of children) {
            if (bailed) break;
            if (child.kind === 'test') await runTest(child, failed);
            else await runDescribe(child, failed);
        }

        const afterErrors: Array<ErrorPayloadInterface> = [];
        if (!inherited.length) await runHooks(node.hooks.afterAll, afterErrors, 'afterAll', false);
        if (afterErrors.length) emit({ kind: 'describe', path: pathOf(node), errors: afterErrors });
    };

    await runDescribe(root, []);
    runningPath = [];
}

/**
 * Calls a function for every live mock.
 *
 * @param action - The function to call
 *
 * @remarks
 * Mocks that were garbage collected are dropped from the registry on the way.
 *
 * @since 2.0.0
 */

function forEachMock(action: (mock: MockState) => void): void {
    for (const ref of MockState.mocks) {
        const mock = ref.deref();
        if (mock) action(mock);
        else MockState.mocks.delete(ref);
    }
}

/**
 * Clears the recorded calls of every mock.
 *
 * @since 1.0.0
 */

export function clearAllMocks(): void {
    forEachMock(mock => mock.mockClear());
}

/**
 * Clears every mock and removes its implementations.
 *
 * @since 1.0.0
 */

export function resetAllMocks(): void {
    forEachMock(mock => mock.mockReset());
}

/**
 * Puts every original back: mocked bindings, spied properties, stubbed globals, and stubbed variables.
 *
 * @since 1.0.0
 */

export function restoreAllMocks(): void {
    forEachMock(mock => mock.mockRestore());
    unstubAll();
}

/**
 * Sets the default timeout before the script registers anything.
 *
 * @param ms - The timeout in milliseconds
 *
 * @since 2.0.0
 */

export function setDefaultTimeout(ms: number): void {
    defaultTimeout = ms;
}
