/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { defaultConfigPath, defaults, loadConfigFile, resolveConfig } from '@config/config';

/**
 * Tests
 */

describe('defaults', () => {
    test('should keep node_modules and .git excluded', () => {
        expect(defaults.exclude.some(pattern => pattern instanceof RegExp && pattern.test('a/node_modules/b'))).toBe(true);
        expect(defaults.exclude.some(pattern => pattern instanceof RegExp && pattern.test('.git/HEAD'))).toBe(true);
    });

    test('should leave at least one parallel lane', () => {
        expect(defaults.parallel).toBeGreaterThanOrEqual(1);
    });
});

describe('loadConfigFile', () => {
    let folder: string;

    beforeEach(() => {
        folder = mkdtempSync(join(tmpdir(), 'xjet-config-'));
    });

    afterEach(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    test('should return an empty object when the file does not exist', async () => {
        await expect(loadConfigFile(join(folder, 'missing.ts'), join(folder, 'cache'))).resolves.toEqual({});
        expect(existsSync(join(folder, 'cache'))).toBe(false);
    });
});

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

    test('should not change the defaults', () => {
        const before = JSON.stringify(defaults);
        resolveConfig({ exclude: [ 'x' ], build: { minify: true }, coverage: true }, {});

        expect(JSON.stringify(defaults)).toBe(before);
    });
});

describe('defaultConfigPath', () => {
    test('should point at xJet/config.xjet.ts inside the project', () => {
        expect(defaultConfigPath('/project')).toBe(resolve('/project', 'xJet/config.xjet.ts'));
    });
});
