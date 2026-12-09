/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { RunnerService } from '@services/runner.service';
import { forceInject, inject } from '@remotex-labs/xinject';
import { ConfigurationService } from '@services/configuration.service';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

// xJet runs from the repository root, and the bundled spec cannot locate itself reliably, so the CLI is found from cwd
const cli = join(process.cwd(), 'dist', 'bash.js');

// Built in pieces, so the build-time scan for module mocks does not pick up the fixtures of this spec
const MOCK = `xJet.${ 'mock' }`;

interface RunInterface {
    status: number | null;
    stdout: string;
    stderr: string;
    report: any;
}

const folders: Array<string> = [];

function project(files: Record<string, string>): string {
    const folder = mkdtempSync(join(tmpdir(), 'xjet-runner-'));
    folders.push(folder);
    for (const [ name, content ] of Object.entries(files)) {
        mkdirSync(dirname(join(folder, name)), { recursive: true });
        writeFileSync(join(folder, name), content);
    }

    return folder;
}

function run(folder: string, args: Array<string> = []): RunInterface {
    const { status, stdout, stderr } = spawnSync(process.execPath, [ cli, '--reporter', 'json', ...args ], {
        cwd: folder, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, timeout: 60_000
    });

    let report: any;
    try {
        report = stdout.trim() ? JSON.parse(stdout) : undefined;
    } catch {
        report = undefined;
    }

    return { status, stdout, stderr, report };
}

function suiteOf(run: RunInterface, file: string): any {
    return run.report.suites.find((suite: any) => suite.source.endsWith(`/${ file }`));
}

function testOf(run: RunInterface, file: string, name: string): any {
    return suiteOf(run, file).tests.find((test: any) => test.name === name);
}

function lines(...code: Array<string>): string {
    return code.join('\n');
}

afterAll(() => {
    for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});

describe('RunnerService', () => {
    describe('run', () => {
        // Suites that failed to build end without a worker, so the runner's own bookkeeping is testable in-process
        const broken = (name: string): any => ({
            source: `/project/${ name }`, script: `/missing/${ name }.js`, inputs: [], error: { name: 'BuildError', message: `${ name } broke` }
        });

        let runner: RunnerService;
        let events: Array<any>;

        beforeEach(() => {
            inject(ConfigurationService).set({ ...DefaultConfiguration, parallel: 1 });
            runner = forceInject(RunnerService);
            events = [];
            runner.subscribe(event => events.push(event));
        });

        afterEach(() => {
            inject(ConfigurationService).set(DefaultConfiguration);
        });

        test('should announce the run, then each suite as it starts and ends', async () => {
            await runner.run([ broken('a.spec.ts'), broken('b.spec.ts') ]);

            expect(events.map(event => event.kind)).toEqual([ 'start', 'suiteStart', 'suiteEnd', 'suiteStart', 'suiteEnd' ]);
            expect(events[0].sources).toEqual([ '/project/a.spec.ts', '/project/b.spec.ts' ]);
        });

        test('should fail a suite that did not build with its build error', async () => {
            const summary = await runner.run([ broken('a.spec.ts') ]);

            expect(summary.suites[0]).toMatchObject({ source: '/project/a.spec.ts', failed: true, tests: [] });
            expect(summary.suites[0].errors[0]).toMatchObject({ name: 'BuildError', message: 'a.spec.ts broke' });
            expect(summary.failedSuites).toBe(1);
            expect(summary.tests).toEqual({ passed: 0, failed: 0, skipped: 0, todo: 0 });
            expect(summary.bailed).toBe(false);
        });

        test('should leave out the suites that had not started after the first failure with bail', async () => {
            inject(ConfigurationService).set({ ...DefaultConfiguration, parallel: 1, bail: true });
            const summary = await runner.run([ broken('a.spec.ts'), broken('b.spec.ts') ]);

            expect(summary.suites.map(suite => suite.source)).toEqual([ '/project/a.spec.ts' ]);
            expect(summary.bailed).toBe(true);
        });

        test('should report the seed only for a shuffled run', async () => {
            inject(ConfigurationService).set({ ...DefaultConfiguration, seed: 5 });

            expect((await runner.run([])).seed).toBeUndefined();

            inject(ConfigurationService).set({ ...DefaultConfiguration, seed: 5, randomize: true });

            expect((await runner.run([])).seed).toBe(5);
        });
    });

    describe('the semantics of a failing run', () => {
        let result: RunInterface;

        beforeAll(() => {
            const folder = project({
                'order.spec.ts': lines(
                    'beforeAll(() => console.log(\'beforeAll outer\'));',
                    'afterAll(() => console.log(\'afterAll outer\'));',
                    'beforeEach(() => console.log(\'beforeEach outer\'));',
                    'afterEach(() => console.log(\'afterEach outer\'));',
                    'describe(\'inner\', () => {',
                    '    beforeAll(() => console.log(\'beforeAll inner\'));',
                    '    afterAll(() => console.log(\'afterAll inner\'));',
                    '    beforeEach(() => console.log(\'beforeEach inner\'));',
                    '    afterEach(() => console.log(\'afterEach inner\'));',
                    '    test(\'first\', () => console.log(\'test first\'));',
                    '    test(\'second\', () => console.warn(\'test second\'));',
                    '});'
                ),
                'modifiers.spec.ts': lines(
                    'test.skip(\'skipped\', () => { throw new Error(\'ran\'); });',
                    'describe.skip(\'skipped describe\', () => { test(\'inside\', () => { throw new Error(\'ran\'); }); });',
                    'test.todo(\'todo\');',
                    'test(\'without a body\');',
                    'test.failing(\'failing that fails\', () => { throw new Error(\'expected\'); });',
                    'test.failing(\'failing that passes\', () => {});',
                    'test(\'done called\', done => { setTimeout(done, 5); });',
                    'test(\'done with an error\', done => { setTimeout(() => done(new Error(\'done failed\')), 5); });',
                    'test(\'times out\', () => new Promise(() => {}), 50);',
                    'test(\'counts assertions\', () => { expect.assertions(2); expect(1).toBe(1); });',
                    'test(\'calls fail\', () => { fail(\'told to fail\'); });',
                    'test(\'has real globals\', () => {',
                    '    const controller = new AbortController();',
                    '    controller.abort();',
                    '    expect(controller.signal.aborted).toBe(true);',
                    '    expect(typeof process.on).toBe(\'function\');',
                    '    expect(typeof structuredClone).toBe(\'function\');',
                    '});'
                ),
                'hooks.spec.ts': lines(
                    'describe(\'broken\', () => {',
                    '    beforeAll(() => { throw new Error(\'setup failed\'); });',
                    '    test(\'a\', () => {});',
                    '    test(\'b\', () => {});',
                    '});',
                    'describe(\'after\', () => {',
                    '    afterAll(() => { throw new Error(\'teardown failed\'); });',
                    '    test(\'c\', () => {});',
                    '});',
                    'test(\'uncaught\', async () => {',
                    '    setTimeout(() => { throw new Error(\'late throw\'); }, 0);',
                    '    await new Promise(resolve => setTimeout(resolve, 30));',
                    '});',
                    'test(\'unhandled\', async () => {',
                    '    Promise.reject(new Error(\'late rejection\'));',
                    '    await new Promise(resolve => setTimeout(resolve, 30));',
                    '});',
                    'test(\'clean\', () => {});'
                ),
                'broken.spec.ts': 'test(\'never\', () => {\n',
                'empty.spec.ts': 'const value = 1;\n'
            });

            result = run(folder);
        }, 60_000);

        test('should exit with 1 and print one JSON report', () => {
            expect(result.status).toBe(1);
            expect(result.report.suites).toHaveLength(5);
        });

        test('should run beforeAll and beforeEach outer to inner and afterEach and afterAll inner to outer', () => {
            const messages = suiteOf(result, 'order.spec.ts').logs.map((log: any) => log.message);

            expect(messages).toEqual([
                'beforeAll outer', 'beforeAll inner',
                'beforeEach outer', 'beforeEach inner', 'test first', 'afterEach inner', 'afterEach outer',
                'beforeEach outer', 'beforeEach inner', 'test second', 'afterEach inner', 'afterEach outer',
                'afterAll inner', 'afterAll outer'
            ]);
        });

        test('should capture console calls as logs with their level and the running test', () => {
            const logs = suiteOf(result, 'order.spec.ts').logs;

            expect(logs.find((log: any) => log.message === 'test first')).toMatchObject({ level: 'info', path: [ 'inner', 'first' ] });
            expect(logs.find((log: any) => log.message === 'test second')).toMatchObject({ level: 'warn', path: [ 'inner', 'second' ] });
            expect(logs[0].location.line).toBe(1);
        });

        test('should report skipped and todo tests without running them', () => {
            expect(testOf(result, 'modifiers.spec.ts', 'skipped').status).toBe('skipped');
            expect(testOf(result, 'modifiers.spec.ts', 'inside')).toMatchObject({ status: 'skipped', path: [ 'skipped describe' ] });
            expect(testOf(result, 'modifiers.spec.ts', 'todo').status).toBe('todo');
            expect(testOf(result, 'modifiers.spec.ts', 'without a body').status).toBe('todo');
        });

        test('should invert the result of a failing test', () => {
            expect(testOf(result, 'modifiers.spec.ts', 'failing that fails').status).toBe('passed');
            expect(testOf(result, 'modifiers.spec.ts', 'failing that passes')).toMatchObject({ status: 'failed' });
            expect(testOf(result, 'modifiers.spec.ts', 'failing that passes').errors[0]).toContain('The test is marked .failing, but it passed.');
        });

        test('should wait for the done callback and fail on the error it receives', () => {
            expect(testOf(result, 'modifiers.spec.ts', 'done called').status).toBe('passed');
            expect(testOf(result, 'modifiers.spec.ts', 'done with an error').errors[0]).toContain('done failed');
        });

        test('should fail a test that exceeds its own timeout', () => {
            const test = testOf(result, 'modifiers.spec.ts', 'times out');

            expect(test.status).toBe('failed');
            expect(test.errors[0]).toContain('TimeoutError: Exceeded the timeout of 50 ms in a test.');
            expect(test.duration).toBeLessThan(2000);
        });

        test('should fail a test that makes fewer assertions than it expects', () => {
            expect(testOf(result, 'modifiers.spec.ts', 'counts assertions').status).toBe('failed');
        });

        test('should fail a test that calls fail()', () => {
            expect(testOf(result, 'modifiers.spec.ts', 'calls fail').errors[0]).toContain('FailError: told to fail');
        });

        test('should give the suite the real Node.js globals', () => {
            expect(testOf(result, 'modifiers.spec.ts', 'has real globals')).toMatchObject({ status: 'passed', errors: [] });
        });

        test('should fail every test of a describe whose beforeAll fails', () => {
            for (const name of [ 'a', 'b' ]) {
                const test = testOf(result, 'hooks.spec.ts', name);

                expect(test.status).toBe('failed');
                expect(test.errors[0]).toContain('setup failed');
            }
        });

        test('should report a failing afterAll as an error of the suite', () => {
            const suite = suiteOf(result, 'hooks.spec.ts');

            expect(testOf(result, 'hooks.spec.ts', 'c').status).toBe('passed');
            expect(suite.errors).toHaveLength(1);
            expect(suite.errors[0]).toContain('In afterAll of "after": teardown failed');
        });

        test('should attribute an uncaught error and an unhandled rejection to the running test', () => {
            expect(testOf(result, 'hooks.spec.ts', 'uncaught').errors[0]).toContain('late throw');
            expect(testOf(result, 'hooks.spec.ts', 'unhandled').errors[0]).toContain('late rejection');
            expect(testOf(result, 'hooks.spec.ts', 'clean').status).toBe('passed');
        });

        test('should report a build error for one spec and still run the others', () => {
            const suite = suiteOf(result, 'broken.spec.ts');

            expect(suite.failed).toBe(true);
            expect(suite.tests).toEqual([]);
            expect(suite.errors[0]).toMatch(/^BuildError: /);
            expect(suiteOf(result, 'order.spec.ts').tests).toHaveLength(2);
        });

        test('should fail a suite that declares no test', () => {
            expect(suiteOf(result, 'empty.spec.ts').errors[0]).toContain('The suite does not declare any test.');
        });

        test('should count the tests of every suite in the summary', () => {
            expect(result.report.tests).toEqual({ passed: 7, failed: 9, skipped: 2, todo: 2 });
            expect(result.report.failedSuites).toBe(4);
        });
    });

    describe('the selection of tests', () => {
        let only: RunInterface;
        let filtered: RunInterface;
        let exact: RunInterface;
        let folder: string;

        beforeAll(() => {
            folder = project({
                'only.spec.ts': lines(
                    'test(\'other\', () => { throw new Error(\'ran\'); });',
                    'test.only(\'chosen\', () => {});',
                    'describe.only(\'group\', () => { test(\'inside\', () => {}); });'
                ),
                'math.spec.ts': lines(
                    'describe(\'math\', () => {',
                    '    test(\'adds (1 + 1)\', () => {});',
                    '    test(\'subtracts\', () => {});',
                    '    describe(\'nested\', () => { test(\'deep\', () => {}); });',
                    '});',
                    'test(\'top\', () => {});'
                )
            });

            only = run(folder, [ 'only.spec.ts' ]);
            filtered = run(folder, [ 'math.spec.ts', '-f', '^math > sub', '-f', 'deep$' ]);
            exact = run(folder, [ 'math.spec.ts', '--exact', 'math > adds (1 + 1)', '-e', '["top"]' ]);
        }, 60_000);

        test('should run only the .only tests and describes and pass', () => {
            expect(only.status).toBe(0);
            expect(testOf(only, 'only.spec.ts', 'other').status).toBe('skipped');
            expect(testOf(only, 'only.spec.ts', 'chosen').status).toBe('passed');
            expect(testOf(only, 'only.spec.ts', 'inside').status).toBe('passed');
            expect(only.report.suites).toHaveLength(1);
        });

        test('should run the tests whose full name matches a filter and skip the rest', () => {
            const statuses = Object.fromEntries(suiteOf(filtered, 'math.spec.ts').tests.map((test: any) => [ test.name, test.status ]));

            expect(statuses).toEqual({ 'adds (1 + 1)': 'skipped', subtracts: 'passed', deep: 'passed', top: 'skipped' });
        });

        test('should run the tests whose name path matches an exact entry literally', () => {
            const statuses = Object.fromEntries(suiteOf(exact, 'math.spec.ts').tests.map((test: any) => [ test.name, test.status ]));

            expect(statuses).toEqual({ 'adds (1 + 1)': 'passed', subtracts: 'skipped', deep: 'skipped', top: 'passed' });
        });

        test('should run every test of a describe that an exact entry names', () => {
            const result = run(folder, [ 'math.spec.ts', '-e', 'math > nested' ]);
            const passed = suiteOf(result, 'math.spec.ts').tests.filter((test: any) => test.status === 'passed').map((test: any) => test.name);

            expect(passed).toEqual([ 'deep' ]);
        }, 30_000);
    });

    describe('the order of tests', () => {
        let first: RunInterface;
        let second: RunInterface;
        let plain: RunInterface;
        const names = Array.from({ length: 12 }, (_, index) => `t${ index }`);

        beforeAll(() => {
            const folder = project({
                'order.spec.ts': names.map(name => `test('${ name }', () => {});`).join('\n')
            });

            first = run(folder, [ '--seed', '123' ]);
            second = run(folder, [ '--seed', '123' ]);
            plain = run(folder);
        }, 60_000);

        const order = (result: RunInterface): Array<string> => suiteOf(result, 'order.spec.ts').tests.map((test: any) => test.name);

        test('should keep the declaration order without a seed', () => {
            expect(order(plain)).toEqual(names);
            expect(plain.report.seed).toBeUndefined();
        });

        test('should shuffle the tests reproducibly for the same seed', () => {
            expect(order(first)).toEqual(order(second));
            expect(order(first)).not.toEqual(names);
            expect([ ...order(first) ].sort()).toEqual([ ...names ].sort());
        });

        test('should report the seed it used', () => {
            expect(first.report.seed).toBe(123);
        });
    });

    describe('the mock cleanup between tests', () => {
        let folder: string;
        let none: RunInterface;
        let clear: RunInterface;
        let restore: RunInterface;

        beforeAll(() => {
            folder = project({
                'clear.spec.ts': lines(
                    'const fn = xJet.fn();',
                    'test(\'calls\', () => { fn(); expect(fn).toHaveBeenCalledTimes(1); });',
                    'test(\'sees no calls\', () => { expect(fn).not.toHaveBeenCalled(); });'
                ),
                'restore.spec.ts': lines(
                    'const target = { read: () => \'real\' };',
                    'test(\'spies\', () => { xJet.spyOn(target, \'read\').mockReturnValue(\'fake\'); expect(target.read()).toBe(\'fake\'); });',
                    'test(\'sees the original\', () => { expect(target.read()).toBe(\'real\'); });'
                )
            });

            none = run(folder);
            clear = run(folder, [ '--clearMocks' ]);
            restore = run(folder, [ '--restoreMocks' ]);
        }, 60_000);

        test('should keep calls and spies between tests by default', () => {
            expect(testOf(none, 'clear.spec.ts', 'sees no calls').status).toBe('failed');
            expect(testOf(none, 'restore.spec.ts', 'sees the original').status).toBe('failed');
        });

        test('should clear the calls but keep the spies with --clearMocks', () => {
            expect(testOf(clear, 'clear.spec.ts', 'sees no calls').status).toBe('passed');
            expect(testOf(clear, 'restore.spec.ts', 'sees the original').status).toBe('failed');
        });

        test('should restore the spies and clear the calls with --restoreMocks', () => {
            expect(restore.status).toBe(0);
            expect(restore.report.tests.passed).toBe(4);
        });
    });

    describe('the bail option', () => {
        let result: RunInterface;

        beforeAll(() => {
            const folder = project({
                'a.spec.ts': lines(
                    'test(\'fails\', () => { throw new Error(\'first failure\'); });',
                    'test(\'not reached\', () => {});'
                ),
                'b.spec.ts': 'test(\'never runs\', () => {});'
            });

            result = run(folder, [ '--bail', '--parallel', '1' ]);
        }, 60_000);

        test('should stop after the first failed test and leave the other suites out', () => {
            expect(result.status).toBe(1);
            expect(result.report.bailed).toBe(true);
            expect(result.report.suites).toHaveLength(1);
            expect(suiteOf(result, 'a.spec.ts').tests.map((test: any) => test.name)).toEqual([ 'fails' ]);
        });
    });

    describe('the configuration and module mocks', () => {
        let result: RunInterface;
        let custom: RunInterface;

        beforeAll(() => {
            const folder = project({
                'xJet/config.xjet.ts': lines(
                    'const timeout: number = 40;',
                    'export default { timeout, exclude: [ \'fixtures\' ] };'
                ),
                'custom.config.ts': 'export default { timeout: 500 };',
                'slow.spec.ts': 'test(\'slow\', () => new Promise(resolve => setTimeout(resolve, 150)));',
                'fixtures/ignored.spec.ts': 'test(\'ignored\', () => {});',
                'dep.ts': 'export function greet(): string { return \'real\'; }\nexport const name = \'dep\';\n',
                'user.ts': 'import { greet } from \'./dep\';\nexport function welcome(): string { return greet(); }\n',
                'mocked.spec.ts': lines(
                    'import { name } from \'./dep\';',
                    'import { welcome } from \'./user\';',
                    `${ MOCK }('./dep', actual => ({ ...actual, greet: xJet.fn(() => 'mocked') }));`,
                    'test(\'reads the replacement through another module\', () => {',
                    '    expect(welcome()).toBe(\'mocked\');',
                    '    expect(name).toBe(\'dep\');',
                    '});'
                )
            });

            result = run(folder);
            custom = run(folder, [ '-c', 'custom.config.ts' ]);
        }, 60_000);

        test('should read the TypeScript config file of the project', () => {
            expect(testOf(result, 'slow.spec.ts', 'slow').errors[0]).toContain('Exceeded the timeout of 40 ms');
            expect(result.report.suites.some((suite: any) => suite.source.includes('fixtures'))).toBe(false);
        });

        test('should read the config file that --config names', () => {
            expect(testOf(custom, 'slow.spec.ts', 'slow').status).toBe('passed');
            expect(custom.report.suites.some((suite: any) => suite.source.includes('fixtures'))).toBe(true);
        });

        test('should replace a mocked module for every importer of the suite', () => {
            expect(testOf(result, 'mocked.spec.ts', 'reads the replacement through another module')).toMatchObject({ status: 'passed', errors: [] });
        });
    });

    describe('the module loading of a suite', () => {
        test('should load a module with a dynamic import inside a test', () => {
            const folder = project({
                'dynamic.spec.ts': lines(
                    'test(\'imports\', async () => {',
                    '    const { basename } = await import(\'node:path\');',
                    '    expect(basename(\'/a/b.ts\')).toBe(\'b.ts\');',
                    '});'
                )
            });

            const result = run(folder);

            expect(result.status).toBe(0);
            expect(testOf(result, 'dynamic.spec.ts', 'imports').status).toBe('passed');
        }, 30_000);
    });

    describe('the remote runners', () => {
        const runnerSource = lines(
            'import { Script, createContext } from \'node:vm\';',
            '',
            'export class VmRunner {',
            '    dispatchTimeout = -1;',
            '    private send: (data: string) => void = () => undefined;',
            '    constructor(public name: string, private fail = false) {}',
            '    connect(onMessage: (data: string) => void): void {',
            '        if (this.fail) throw new Error(\'no route to host\');',
            '        this.send = onMessage;',
            '    }',
            '    dispatch(suite: Buffer, id: string, path: string): void {',
            '        const context = createContext({ dispatch: this.send, setTimeout, clearTimeout, setInterval, clearInterval, setImmediate });',
            '        try {',
            '            new Script(suite.toString(), { filename: path }).runInContext(context);',
            '        } catch (error: any) {',
            '            const errors = [{ name: error.name, message: error.message, stack: error.stack }];',
            '            this.send(JSON.stringify({ suite: id, event: { kind: \'done\', duration: 0, errors } }));',
            '        }',
            '    }',
            '}'
        );

        const specs = {
            'math.spec.ts': lines(
                'describe(\'math\', () => {',
                '    test(\'adds\', () => {',
                '        console.log(\'remote log\');',
                '        expect(1 + 1).toBe(2);',
                '    });',
                '',
                '    test(\'fails\', () => {',
                '        expect(1 + 1).toBe(3);',
                '    });',
                '});'
            ),
            'broken.spec.ts': 'throw new Error(\'broken at load\');\n'
        };

        let result: RunInterface;

        beforeAll(() => {
            result = run(project({
                ...specs,
                'runner.ts': runnerSource,
                'xJet/config.xjet.ts': lines(
                    'import { VmRunner } from \'../runner\';',
                    'export default { testRunners: [ new VmRunner(\'one\'), new VmRunner(\'two\') ] };'
                )
            }));
        }, 60_000);

        test('should run every suite once on every runner', () => {
            const runs = result.report.suites.map((suite: any) => `${ suite.runner } ${ suite.file }`).sort();

            expect(runs).toEqual([ 'one broken.spec.ts', 'one math.spec.ts', 'two broken.spec.ts', 'two math.spec.ts' ]);
        });

        test('should report the tests, logs, and failures that the remote runtime sends back', () => {
            const math = result.report.suites.find((suite: any) => suite.runner === 'one' && suite.file === 'math.spec.ts');

            expect(math.tests.map((test: any) => [ test.name, test.status ])).toEqual([[ 'adds', 'passed' ], [ 'fails', 'failed' ]]);
            expect(math.logs[0].message).toBe('remote log');
            expect(math.tests[1].location.line).toBe(7);
        });

        test('should map a failure in a remote suite back to its source line', () => {
            const math = result.report.suites.find((suite: any) => suite.runner === 'two' && suite.file === 'math.spec.ts');

            expect(math.tests[1].errors[0]).toContain('math.spec.ts:8:');
        });

        test('should fail a suite that throws while it loads, with the error mapped', () => {
            const broken = result.report.suites.find((suite: any) => suite.runner === 'one' && suite.file === 'broken.spec.ts');

            expect(broken.failed).toBe(true);
            expect(broken.errors[0]).toContain('Error: broken at load');
            expect(broken.errors[0]).toContain('broken.spec.ts:1:');
            expect(result.status).toBe(1);
        });

        test('should run in a bare sandbox that has nothing but dispatch, without timers or a console', () => {
            const bare = run(project({
                'bare.spec.ts': lines(
                    'test(\'awaits\', async () => {',
                    '    console.log(\'no console here\');',
                    '    expect(await Promise.resolve(2)).toBe(2);',
                    '});',
                    '',
                    'test(\'fails\', () => {',
                    '    expect(1).toBe(2);',
                    '});'
                ),
                'runner.ts': lines(
                    'import { Script, createContext } from \'node:vm\';',
                    'export class BareRunner {',
                    '    name = \'bare\';',
                    '    private send: (data: string) => void = () => undefined;',
                    '    connect(onMessage: (data: string) => void): void { this.send = onMessage; }',
                    '    dispatch(suite: Buffer, id: string, path: string): void {',
                    '        new Script(suite.toString(), { filename: path }).runInContext(createContext({ dispatch: this.send }));',
                    '    }',
                    '}'
                ),
                'xJet/config.xjet.ts': lines(
                    'import { BareRunner } from \'../runner\';',
                    'export default { testRunners: [ new BareRunner() ] };'
                )
            }));

            const suite = bare.report.suites[0];
            expect(suite.tests.map((test: any) => [ test.name, test.status ])).toEqual([[ 'awaits', 'passed' ], [ 'fails', 'failed' ]]);
            expect(suite.logs[0].message).toBe('no console here');
            expect(suite.tests[1].errors[0]).toContain('bare.spec.ts:7:');
        }, 60_000);

        test('should collect coverage from the suites that ran on remote runners', () => {
            const folder = project({
                'src/sign.ts': lines(
                    'export function sign(value: number): string {',
                    '    return value < 0 ? \'negative\' : \'positive\';',
                    '}',
                    'export function unused(): number {',
                    '    return 1;',
                    '}'
                ),
                'sign.spec.ts': lines(
                    'import { sign } from \'./src/sign\';',
                    'test(\'signs\', () => { expect(sign(1)).toBe(\'positive\'); });'
                ),
                'runner.ts': runnerSource,
                'xJet/config.xjet.ts': lines(
                    'import { VmRunner } from \'../runner\';',
                    'export default { testRunners: [ new VmRunner(\'one\') ] };'
                )
            });
            const covered = run(folder, [ '--coverage', '--coverageReporters', 'json-summary' ]);
            const summary = JSON.parse(readFileSync(join(folder, 'coverage', 'coverage-summary.json'), 'utf8'));

            expect(covered.status).toBe(0);
            expect(summary.total.functions).toMatchObject({ covered: 1, total: 2 });
            expect(summary.total.branches).toMatchObject({ covered: 1, total: 2 });
            expect(summary.total.lines).toMatchObject({ covered: 1, total: 2 });
        }, 60_000);

        test('should fail every suite of a runner that cannot connect, with the reason', () => {
            const failed = run(project({
                'math.spec.ts': specs['math.spec.ts'],
                'runner.ts': runnerSource,
                'xJet/config.xjet.ts': lines(
                    'import { VmRunner } from \'../runner\';',
                    'export default { testRunners: [ new VmRunner(\'down\', true) ] };'
                )
            }));

            expect(failed.status).toBe(1);
            expect(failed.report.suites[0].errors[0]).toContain('The runner "down" could not connect: no route to host');
        }, 60_000);
    });

    describe('the coverage', () => {
        const sources = {
            'src/math.ts': lines(
                'export function sign(value: number): string {',
                '    if (value < 0) {',
                '        return \'negative\';',
                '    }',
                '',
                '    return \'positive\';',
                '}'
            ),
            'math.spec.ts': lines(
                'import { sign } from \'./src/math\';',
                'test(\'signs\', () => { expect(sign(1)).toBe(\'positive\'); });'
            )
        };

        test('should write the default reports of Jest to coverage/ with --coverage', () => {
            const folder = project(sources);
            const result = run(folder, [ '--coverage' ]);
            const coverage = join(folder, 'coverage');

            expect(result.status).toBe(0);
            expect(readdirSync(coverage).sort()).toEqual([ 'clover.xml', 'coverage-final.json', 'lcov-report', 'lcov.info' ]);
            expect(existsSync(join(coverage, 'lcov-report', 'index.html'))).toBe(true);
            expect(readFileSync(join(coverage, 'lcov.info'), 'utf8')).toContain('math.ts');
            expect(readFileSync(join(coverage, 'lcov.info'), 'utf8')).not.toContain('math.spec.ts');
            expect(result.stderr).toContain('All files');
        }, 60_000);

        test('should write only the reporters and to the folder that the flags name', () => {
            const folder = project(sources);
            const result = run(folder, [ '--coverage', '--coverageReporters', 'cobertura', '--coverageDirectory', 'out' ]);

            expect(result.status).toBe(0);
            expect(readdirSync(join(folder, 'out'))).toEqual([ 'cobertura-coverage.xml' ]);
            expect(readFileSync(join(folder, 'out', 'cobertura-coverage.xml'), 'utf8')).toContain('filename="src/math.ts"');
            expect(existsSync(join(folder, 'coverage'))).toBe(false);
        }, 60_000);

        test('should exit with 1 and say which threshold failed when coverage falls short', () => {
            const folder = project(sources);
            const result = run(folder, [ '--coverage', '--coverageReporters', 'none', '--coverageThreshold', '{"global":{"lines":100}}' ]);

            expect(result.status).toBe(1);
            expect(result.report.tests.passed).toBe(1);
            expect(result.stderr).toContain('xJet: "global" coverage threshold for lines (100%) not met: 66.66%');
        }, 60_000);

        test('should write nothing and say why when no source file was collected', () => {
            const folder = project({ 'ok.spec.ts': 'test(\'ok\', () => { expect(1).toBe(1); });' });
            const result = run(folder, [ '--coverage' ]);

            expect(result.status).toBe(0);
            expect(result.stderr).toContain('Coverage was not collected: no source file that the specs import matches coverage.include (collectCoverageFrom).');
            expect(existsSync(join(folder, 'coverage'))).toBe(false);
        }, 60_000);
    });

    describe('the exit codes', () => {
        let folder: string;

        beforeAll(() => {
            folder = project({ 'ok.spec.ts': 'test(\'ok\', () => {});' });
        });

        test('should exit with 0 when every suite passes', () => {
            const result = run(folder);

            expect(result.status).toBe(0);
            expect(result.report.tests.passed).toBe(1);
        }, 30_000);

        test('should exit with 2 for an unknown flag', () => {
            const result = run(folder, [ '--nope' ]);

            expect(result.status).toBe(2);
            expect(result.stderr).toContain('xJet:');
        }, 30_000);

        test('should exit with 2 for a number flag that is not a number', () => {
            const result = run(folder, [ '--timeout', 'soon' ]);

            expect(result.status).toBe(2);
            expect(result.stderr).toContain('--timeout expects a number, received "soon".');
        }, 30_000);

        test('should exit with 1 when no spec matches', () => {
            const result = run(folder, [ 'missing/**' ]);

            expect(result.status).toBe(1);
            expect(result.stderr).toContain('No spec files found.');
        }, 30_000);
    });
});
