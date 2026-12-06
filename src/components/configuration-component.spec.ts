/**
 * Imports
 */

import { DefaultConfiguration } from '@constants/configuration.constant';
import { fromJest, resolveConfig } from '@components/configuration.component';

/**
 * Tests
 */

const defaults = DefaultConfiguration;

describe('resolveConfig', () => {
    test('should return the defaults without a file or flags', () => {
        const config = resolveConfig({}, {});

        expect(config.files).toEqual(defaults.files);
        expect(config.timeout).toBe(5000);
        expect(config.reporter).toBe('default');
        expect(config.coverage).toEqual(defaults.coverage);
        expect(config.build).toEqual(defaults.build);
        expect(config.seed).toBeUndefined();
    });

    test('should let the file override the defaults and the command line override the file', () => {
        const config = resolveConfig({ timeout: 100, bail: true, reporter: 'json' }, { timeout: 200 });

        expect(config.timeout).toBe(200);
        expect(config.bail).toBe(true);
        expect(config.reporter).toBe('json');
    });

    test('should add every exclude list to the defaults', () => {
        const config = resolveConfig({ exclude: [ 'fixtures' ] }, { exclude: [ /tmp/ ] });

        expect(config.exclude).toEqual([ ...defaults.exclude, 'fixtures', /tmp/ ]);
    });

    test('should merge build one level deep', () => {
        const config = resolveConfig({ build: { external: [ 'esbuild' ] } }, { build: { minify: true } });

        expect(config.build).toEqual({ ...defaults.build, external: [ 'esbuild' ], minify: true });
    });

    test('should turn coverage on with the default settings for coverage: true', () => {
        const config = resolveConfig({ coverage: true }, {});

        expect(config.coverage).toEqual({ ...defaults.coverage, enabled: true });
    });

    test('should turn coverage on and merge the settings for a coverage object', () => {
        const config = resolveConfig({ coverage: { directory: 'cov' } }, { coverage: <any> { reporters: [ 'lcov' ] } });

        expect(config.coverage).toEqual({ ...defaults.coverage, enabled: true, directory: 'cov', reporters: [ 'lcov' ] });
    });

    test('should keep coverage off when the object turns it off', () => {
        expect(resolveConfig({ coverage: { enabled: false, directory: 'cov' } }, {}).coverage.enabled).toBe(false);
    });

    test('should let the command line turn coverage on over a file that leaves it off', () => {
        expect(resolveConfig({ coverage: false }, { coverage: <any> true }).coverage.enabled).toBe(true);
    });

    test.each`
        value         | expected
        ${ 'Debug' }  | ${ 'debug' }
        ${ 'WARN' }   | ${ 'warn' }
        ${ 'info' }   | ${ 'info' }
    `('should lowercase the log level $value', ({ value, expected }: any) => {
        expect(resolveConfig({ logLevel: value }, {}).logLevel).toBe(expected);
    });

    test.each`
        value     | expected
        ${ 2.7 }  | ${ 2 }
        ${ 0 }    | ${ 1 }
        ${ -3 }   | ${ 1 }
    `('should floor parallel $value to $expected', ({ value, expected }: any) => {
        expect(resolveConfig({ parallel: value }, {}).parallel).toBe(expected);
    });

    test('should generate a seed when randomize has none', () => {
        const seed = resolveConfig({ randomize: true }, {}).seed!;

        expect(Number.isInteger(seed)).toBe(true);
        expect(seed).toBeGreaterThanOrEqual(0);
        expect(seed).toBeLessThan(2 ** 31);
    });

    test('should keep a given seed', () => {
        expect(resolveConfig({ randomize: true }, { seed: 9 }).seed).toBe(9);
    });

    test('should keep node_modules and .git excluded', () => {
        const exclude = resolveConfig({}, {}).exclude;

        expect(exclude.some(pattern => pattern instanceof RegExp && pattern.test('a/node_modules/b'))).toBe(true);
        expect(exclude.some(pattern => pattern instanceof RegExp && pattern.test('.git/HEAD'))).toBe(true);
    });

    test('should leave at least one parallel lane by default', () => {
        expect(resolveConfig({}, {}).parallel).toBeGreaterThanOrEqual(1);
    });

    describe('the coverage options under Jest\'s names', () => {
        test('should map each Jest option from the config file onto coverage', () => {
            const config = resolveConfig({
                collectCoverage: true,
                coverageDirectory: 'reports',
                coverageReporters: [ 'cobertura', [ 'text', { skipFull: true }]],
                collectCoverageFrom: [ 'src/**' ],
                coveragePathIgnorePatterns: [ 'generated' ],
                coverageThreshold: { global: { lines: 80 } }
            }, {});

            expect(config.coverage).toEqual({
                enabled: true,
                directory: 'reports',
                reporters: [ 'cobertura', [ 'text', { skipFull: true }]],
                include: [ 'src/**' ],
                exclude: [ ...defaults.coverage.exclude, /generated/ ],
                thresholds: { global: { lines: 80 } }
            });
        });

        test('should map each Jest option from the command line onto coverage', () => {
            const config = resolveConfig({}, {
                coverageDirectory: 'cli-out',
                coverageReporters: [ 'json' ],
                collectCoverageFrom: [ 'lib/**', '!lib/vendor/**' ],
                coverageThreshold: { global: { branches: -3 } }
            });

            expect(config.coverage).toEqual({
                ...defaults.coverage,
                directory: 'cli-out',
                reporters: [ 'json' ],
                include: [ 'lib/**' ],
                exclude: [ ...defaults.coverage.exclude, 'lib/vendor/**' ],
                thresholds: { global: { branches: -3 } }
            });
        });

        test('should let the Jest names win over the coverage object of the same source', () => {
            const config = resolveConfig({
                coverage: { directory: 'cov', reporters: [ 'text' ], enabled: false },
                coverageDirectory: 'jest-cov',
                coverageReporters: [ 'lcov' ],
                collectCoverage: true
            }, {});

            expect(config.coverage.directory).toBe('jest-cov');
            expect(config.coverage.reporters).toEqual([ 'lcov' ]);
            expect(config.coverage.enabled).toBe(true);
        });

        test('should let the command line win over the Jest names of the config file', () => {
            const config = resolveConfig({ coverageDirectory: 'file-out', collectCoverage: false }, { coverageDirectory: 'cli-out', coverage: <any> true });

            expect(config.coverage.directory).toBe('cli-out');
            expect(config.coverage.enabled).toBe(true);
        });

        test('should keep the coverage settings that no Jest option sets', () => {
            const config = resolveConfig({ coverage: { directory: 'cov' } }, { coverageReporters: [ 'none' ] });

            expect(config.coverage).toEqual({ ...defaults.coverage, enabled: true, directory: 'cov', reporters: [ 'none' ] });
        });
    });

    test('should not change the defaults', () => {
        const before = JSON.stringify(defaults);
        resolveConfig({ exclude: [ 'x' ], build: { minify: true }, coverage: true }, {});

        expect(JSON.stringify(defaults)).toBe(before);
    });
});

describe('fromJest', () => {
    test('should set nothing for a source without Jest options', () => {
        expect(fromJest({})).toEqual({
            enabled: undefined, directory: undefined, reporters: undefined, thresholds: undefined, include: undefined, exclude: undefined
        });
    });

    test('should pass collectCoverage, coverageDirectory, coverageReporters, and coverageThreshold through', () => {
        const thresholds = { './src/': { functions: 90 } };

        expect(fromJest({ collectCoverage: false, coverageDirectory: 'out', coverageReporters: [ 'html' ], coverageThreshold: thresholds })).toMatchObject({
            enabled: false, directory: 'out', reporters: [ 'html' ], thresholds
        });
    });

    test('should split collectCoverageFrom into the globs to include and the ! globs to leave out', () => {
        const result = fromJest({ collectCoverageFrom: [ 'src/**/*.ts', '!src/**/*.d.ts', 'lib/**', '!**/index.ts' ] });

        expect(result.include).toEqual([ 'src/**/*.ts', 'lib/**' ]);
        expect(result.exclude).toEqual([ ...defaults.coverage.exclude, 'src/**/*.d.ts', '**/index.ts' ]);
    });

    test('should leave include unset when collectCoverageFrom only leaves files out', () => {
        const result = fromJest({ collectCoverageFrom: [ '!src/generated/**' ] });

        expect(result.include).toBeUndefined();
        expect(result.exclude).toEqual([ ...defaults.coverage.exclude, 'src/generated/**' ]);
    });

    test('should read coveragePathIgnorePatterns as regular expressions after the ! globs', () => {
        const result = fromJest({ collectCoverageFrom: [ '!a/**' ], coveragePathIgnorePatterns: [ '/fixtures/', '\\.mock\\.ts$' ] });

        expect(result.exclude).toEqual([ ...defaults.coverage.exclude, 'a/**', /\/fixtures\//, /\.mock\.ts$/ ]);
        expect((<Array<RegExp>> result.exclude).at(-1)!.test('src/a.mock.ts')).toBe(true);
    });

    test('should keep the default exclusions, so specs and node_modules stay out', () => {
        const exclude = fromJest({ coveragePathIgnorePatterns: [ 'x' ] }).exclude!;

        expect(exclude.slice(0, defaults.coverage.exclude.length)).toEqual(defaults.coverage.exclude);
    });

    test('should leave exclude unset without exclusions', () => {
        expect(fromJest({ collectCoverageFrom: [ 'src/**' ], coveragePathIgnorePatterns: [] }).exclude).toBeUndefined();
    });
});
