/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageMetaInterface } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { RunnerService } from '@services/runner.service';
import { CoverageModule } from '@coverage/coverage.module';
import { CoverageService } from '@remotex-labs/xjet-coverage';
import { DefaultConfiguration } from '@constants/configuration.constant';

/**
 * Tests
 */

// A runner and a coverage module for the defaults with some options changed
const create = (options: object = {}): { runner: RunnerService; module: CoverageModule } => {
    const config = <any> { ...DefaultConfiguration, ...options };

    return { runner: new RunnerService(config), module: new CoverageModule(config) };
};

const meta: CoverageMetaInterface = { statements: [[ 1, 1 ]], functions: [], branches: [] };

describe('CoverageModule', () => {
    describe('start', () => {
        test('should load nothing and drop the last coverage when coverage is off', async () => {
            const { module } = create();
            module.service = <any> {};

            expect(await module.start()).toBeUndefined();
            expect(module.service).toBeUndefined();
        });

        test('should start the coverage of the run from the package, with the include and exclude globs', async () => {
            const { module } = create({ coverage: true, coverageInclude: [ 'lib/**', 'src/**' ], coverageExclude: [ 'src/gen/**' ] });
            const service = await module.start();

            expect(service).toBeInstanceOf(CoverageService);
            expect(module.service).toBe(service);
            expect([ 'lib/a.ts', 'src/a.ts', 'src/gen/a.ts', 'other/a.ts' ].map(path => service!.collector.included(path))).toEqual([ true, true, false, false ]);
        });

        test('should leave out the files that a ! glob of files leaves out of the spec search', async () => {
            const { module } = create({ coverage: true, files: [ '**/*.spec.ts', '!src/legacy/**' ] });
            const service = await module.start();

            expect([ 'src/a.ts', 'src/legacy/a.ts' ].map(path => service!.collector.included(path))).toEqual([ true, false ]);
        });

        test('should always leave out dependencies, build output, specs, and config files', async () => {
            const { module } = create({ coverage: true });
            const service = await module.start();
            const left = [ 'node_modules/x/a.js', 'dist/index.js', 'coverage/a.js', 'xJet/config.xjet.ts', 'src/a.spec.ts', 'src/a.d.ts', 'eslint.config.mjs', 'config.xbuild.ts' ];

            expect(left.filter(path => service!.collector.included(path))).toEqual([]);
            expect(service!.collector.included('src/a.ts')).toBe(true);
        });

        test('should start from zero on every run', async () => {
            const { module } = create({ coverage: true });
            const first = await module.start();

            expect(await module.start()).not.toBe(first);
        });

        test('should say how to install the package when it is missing', async () => {
            const { module } = create({ coverage: true });

            await expect(module.start('@remotex-labs/xjet-coverage-missing')).rejects.toThrow(
                'Coverage needs the @remotex-labs/xjet-coverage-missing package. Install it next to xJet: npm install -D @remotex-labs/xjet-coverage-missing'
            );
        });
    });

    describe('attach', () => {
        test('should hand the files of each coverage event to the collector, keyed by path', async () => {
            const { runner, module } = create({ coverage: true });
            const add = xJet.spyOn((await module.start())!.collector, 'add').mockReturnValue(undefined);
            module.attach(runner);
            runner.next({ kind: 'coverage', source: 'a.spec.ts', files: [{ path: '/a.ts', meta, statements: [ 2 ], functions: [], branches: [] }] });
            runner.next({ kind: 'suiteStart', source: 'a.spec.ts' });

            expect(add).toHaveBeenCalledTimes(1);
            expect(add).toHaveBeenCalledWith({ '/a.ts': { meta, statements: [ 2 ], functions: [], branches: [] } });
        });

        test('should listen only once when attached again', async () => {
            const { runner, module } = create({ coverage: true });
            const add = xJet.spyOn((await module.start())!.collector, 'add').mockReturnValue(undefined);
            module.attach(runner);
            module.attach(runner);
            runner.next({ kind: 'coverage', source: 'a.spec.ts', files: [] });

            expect(add).toHaveBeenCalledTimes(1);
        });

        test('should ignore coverage events when coverage is off', () => {
            const { runner, module } = create();
            module.attach(runner);

            expect(() => runner.next({ kind: 'coverage', source: 'a.spec.ts', files: [] })).not.toThrow();
        });
    });
});
