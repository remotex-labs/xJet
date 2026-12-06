/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { compileGlob, discover, isGlob, matcher, toPosix } from '@host/discovery';

/**
 * Tests
 */

const files = [
    'src/a.spec.ts',
    'src/b.spec.ts',
    'src/helper.ts',
    'src/nested/c.spec.ts',
    'src/nested/deep/d.test.ts',
    'lib/e.spec.ts',
    'node_modules/pkg/f.spec.ts',
    'dist/g.spec.ts'
];

describe('toPosix', () => {
    test('should leave a path with forward slashes untouched', () => {
        expect(toPosix('src/a/b.ts')).toBe('src/a/b.ts');
    });

    test('should turn the platform separators into forward slashes', () => {
        expect(toPosix([ 'src', 'a', 'b.ts' ].join(sep))).toBe('src/a/b.ts');
    });
});

describe('isGlob', () => {
    test.each`
        value                   | expected
        ${ 'src/**/*.ts' }      | ${ true }
        ${ 'src/?.ts' }         | ${ true }
        ${ 'src/[ab].ts' }      | ${ true }
        ${ 'src/{a,b}.ts' }     | ${ true }
        ${ 'src/a.spec.ts' }    | ${ false }
        ${ 'src/nested' }       | ${ false }
    `('should judge $value as glob: $expected', ({ value, expected }: any) => {
        expect(isGlob(value)).toBe(expected);
    });
});

describe('compileGlob', () => {
    test.each`
        glob                      | path                          | expected
        ${ '**/*.spec.ts' }       | ${ 'a.spec.ts' }              | ${ true }
        ${ '**/*.spec.ts' }       | ${ 'src/a/b.spec.ts' }        | ${ true }
        ${ '**/*.spec.ts' }       | ${ 'src/a.test.ts' }          | ${ false }
        ${ 'src/**' }             | ${ 'src/a/b/c.ts' }           | ${ true }
        ${ 'src/**' }             | ${ 'lib/a.ts' }               | ${ false }
        ${ 'src/*.ts' }           | ${ 'src/a.ts' }               | ${ true }
        ${ 'src/*.ts' }           | ${ 'src/a/b.ts' }             | ${ false }
        ${ 'src/?.ts' }           | ${ 'src/a.ts' }               | ${ true }
        ${ 'src/?.ts' }           | ${ 'src/ab.ts' }              | ${ false }
        ${ 'src/?.ts' }           | ${ 'src//.ts' }               | ${ false }
        ${ 'src/[ab].ts' }        | ${ 'src/b.ts' }               | ${ true }
        ${ 'src/[ab].ts' }        | ${ 'src/c.ts' }               | ${ false }
        ${ 'src/{a,b.c}.ts' }     | ${ 'src/b.c.ts' }             | ${ true }
        ${ 'src/{a,b.c}.ts' }     | ${ 'src/bxc.ts' }             | ${ false }
        ${ 'src/{a,b}.ts' }       | ${ 'src/a.ts' }               | ${ true }
        ${ './src/*.ts' }         | ${ 'src/a.ts' }               | ${ true }
        ${ 'src/a.ts' }           | ${ 'src/axts' }               | ${ false }
        ${ 'src/[a.ts' }          | ${ 'src/[a.ts' }              | ${ true }
        ${ 'src/{a.ts' }          | ${ 'src/{a.ts' }              | ${ true }
    `('should judge $path against $glob as $expected', ({ glob, path, expected }: any) => {
        expect(compileGlob(glob).test(path)).toBe(expected);
    });

    test('should anchor the expression at both ends', () => {
        const regex = compileGlob('*.ts');

        expect(regex.test('a.ts')).toBe(true);
        expect(regex.test('a.tsx')).toBe(false);
        expect(regex.test('src/a.ts')).toBe(false);
    });
});

describe('matcher', () => {
    test('should test a regular expression as it is', () => {
        const matches = matcher([ /fixtures/ ]);

        expect(matches('src/fixtures/a.ts')).toBe(true);
        expect(matches('src/a.ts')).toBe(false);
    });

    test('should compile a glob', () => {
        const matches = matcher([ 'src/**/*.spec.ts' ]);

        expect(matches('src/x/a.spec.ts')).toBe(true);
        expect(matches('lib/a.spec.ts')).toBe(false);
    });

    test('should match a literal path and everything inside it as a folder', () => {
        const matches = matcher([ './src/nested/' ]);

        expect(matches('src/nested')).toBe(true);
        expect(matches('src/nested/a.ts')).toBe(true);
        expect(matches('src/nested2/a.ts')).toBe(false);
        expect(matches('src')).toBe(false);
    });

    test('should match when any pattern matches', () => {
        const matches = matcher([ /x/, 'lib', '**/*.md' ]);

        expect(matches('lib/a.ts')).toBe(true);
        expect(matches('docs/a.md')).toBe(true);
        expect(matches('src/x.ts')).toBe(true);
        expect(matches('src/a.ts')).toBe(false);
    });

    test('should match nothing for an empty list', () => {
        expect(matcher([])('src/a.ts')).toBe(false);
    });
});

describe('discover', () => {
    let cwd: string;
    const specs = [ '**/*.spec.ts', '**/*.test.ts' ];
    const exclude = [ /(^|\/)node_modules(\/|$)/, 'dist' ];
    const rel = (paths: Array<string>): Array<string> => paths.map(path => toPosix(path.slice(cwd.length + 1)));

    beforeEach(() => {
        cwd = mkdtempSync(join(tmpdir(), 'xjet-discover-'));
        for (const file of files) {
            const path = join(cwd, file);
            mkdirSync(join(path, '..'), { recursive: true });
            writeFileSync(path, '');
        }
    });

    afterEach(() => {
        rmSync(cwd, { recursive: true, force: true });
    });

    test('should find every spec outside the excluded folders, sorted', () => {
        const found = discover(cwd, specs, exclude, []);

        expect(rel(found)).toEqual([
            'lib/e.spec.ts',
            'src/a.spec.ts',
            'src/b.spec.ts',
            'src/nested/c.spec.ts',
            'src/nested/deep/d.test.ts'
        ]);
    });

    test('should return absolute paths', () => {
        const found = discover(cwd, specs, exclude, []);

        expect(found[0]).toBe(join(cwd, 'lib/e.spec.ts'));
    });

    test('should take an existing file even when it does not match the spec patterns', () => {
        const found = discover(cwd, specs, exclude, [ 'src/helper.ts' ]);

        expect(rel(found)).toEqual([ 'src/helper.ts' ]);
    });

    test('should narrow the run to the specs inside a folder', () => {
        const found = discover(cwd, specs, exclude, [ 'src/nested' ]);

        expect(rel(found)).toEqual([ 'src/nested/c.spec.ts', 'src/nested/deep/d.test.ts' ]);
    });

    test('should narrow the run to the specs that match a glob', () => {
        const found = discover(cwd, specs, exclude, [ '**/*.test.ts' ]);

        expect(rel(found)).toEqual([ 'src/nested/deep/d.test.ts' ]);
    });

    test('should drop duplicates when several suite entries pick the same spec', () => {
        const found = discover(cwd, specs, exclude, [ 'src/a.spec.ts', 'src', 'src/*.spec.ts' ]);

        expect(rel(found)).toEqual([ 'src/a.spec.ts', 'src/b.spec.ts', 'src/nested/c.spec.ts', 'src/nested/deep/d.test.ts' ]);
    });

    test('should not find specs inside an excluded folder even when a suite names it', () => {
        const found = discover(cwd, specs, exclude, [ 'dist' ]);

        expect(found).toEqual([]);
    });

    test('should return nothing when a suite matches no spec', () => {
        expect(discover(cwd, specs, exclude, [ 'missing/**' ])).toEqual([]);
    });
});
