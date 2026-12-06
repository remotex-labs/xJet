/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { Char } from '@constants/char.constant';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { at, lit, group, isGlobstar, classEnd, createMatcher } from '@components/glob.component';
import { compileClass, collectFiles, globToRegExp, compileFragment } from '@components/glob.component';
import { findClose, segmentEnd, braceClose, isGlob, matcher, toPosix } from '@components/glob.component';

/**
 * Tests
 */

describe('lit', () => {
    test.each`
        char                    | expected
        ${ '.' }    | ${ '\\.' }
        ${ '+' }    | ${ '\\+' }
        ${ '^' }    | ${ '\\^' }
        ${ '$' }    | ${ '\\$' }
        ${ '(' }    | ${ '\\(' }
        ${ ')' }    | ${ '\\)' }
        ${ '|' }    | ${ '\\|' }
        ${ '\\' }   | ${ '\\\\' }
        ${ '{' }    | ${ '\\{' }
        ${ '}' }    | ${ '\\}' }
        ${ '[' }    | ${ '\\[' }
        ${ ']' }    | ${ '\\]' }
        ${ '*' }    | ${ '\\*' }
        ${ '?' }    | ${ '\\?' }
    `('should escape regex metacharacter $char', ({ char, expected }) => {
        expect(lit(char)).toBe(expected);
    });

    test('should pass through ordinary characters unescaped', () => {
        expect(lit('a')).toBe('a');
        expect(lit('Z')).toBe('Z');
        expect(lit('9')).toBe('9');
        expect(lit('/')).toBe('/');
    });
});

describe('at', () => {
    test.each`
        glob            | index      | expected
        ${ 'a*b' }  | ${ 0 }    | ${ 97 }
        ${ 'a*b' }  | ${ 1 }    | ${ Char.Star }
        ${ 'a/b' }  | ${ 1 }    | ${ Char.Slash }
    `('should read the code unit of $glob at $index', ({ glob, index, expected }: any) => {
        expect(at(glob, index)).toBe(expected);
    });

    test('should return NaN past the end of the string', () => {
        expect(at('a*b', 9)).toBeNaN();
    });
});

describe('isGlobstar', () => {
    test.each`
        glob                | index      | expected
        ${ '**' }       | ${ 0 }    | ${ true }
        ${ '**/a' }     | ${ 0 }    | ${ true }
        ${ 'a/**' }     | ${ 2 }    | ${ true }
        ${ 'a/**/b' }   | ${ 2 }    | ${ true }
        ${ 'a**' }      | ${ 1 }    | ${ false }
        ${ 'a**b' }     | ${ 1 }    | ${ false }
        ${ '**b' }      | ${ 0 }    | ${ false }
    `('should judge the ** of $glob at $index as $expected', ({ glob, index, expected }: any) => {
        expect(isGlobstar(glob, index)).toBe(expected);
    });
});

describe('group', () => {
    test('should wrap a fragment in a non-capturing group', () => {
        expect(group('a|b')).toBe('(?:a|b)');
    });
});

describe('classEnd', () => {
    test.each`
        glob                    | expected
        ${ '[abc]def' }     | ${ 4 }
        ${ '[]abc]' }       | ${ 5 }
        ${ '[!]a]' }        | ${ 4 }
        ${ '[^]a]' }        | ${ 4 }
        ${ '[a\\]b]' }      | ${ 5 }
        ${ '[abc' }         | ${ 4 }
    `('should end the class of $glob at $expected', ({ glob, expected }: any) => {
        expect(classEnd(glob, 0)).toBe(expected);
    });
});

describe('findClose', () => {
    test.each`
        glob                    | expected
        ${ '@(a|b)c' }      | ${ 5 }
        ${ '@(a|(b))' }     | ${ 7 }
        ${ '@([)])x' }      | ${ 5 }
        ${ '@(a\\)b)' }     | ${ 6 }
        ${ '@(a' }          | ${ -1 }
    `('should close the group of $glob at $expected', ({ glob, expected }: any) => {
        expect(findClose(glob, 1)).toBe(expected);
    });
});

describe('braceClose', () => {
    test.each`
        glob                    | expected
        ${ '{a,b}c' }       | ${ 4 }
        ${ '{a,{b,c}}' }    | ${ 8 }
        ${ '{a,[}]b}' }     | ${ 7 }
        ${ '{a\\},b}' }     | ${ 6 }
        ${ '{abc}' }        | ${ -1 }
        ${ '{a,b' }         | ${ -1 }
    `('should close the brace group of $glob at $expected', ({ glob, expected }: any) => {
        expect(braceClose(glob, 0)).toBe(expected);
    });
});

describe('compileClass', () => {
    test.each`
        glob                | source                | next
        ${ '[a-z]x' }   | ${ '[a-z]' }      | ${ 5 }
        ${ '[!a]' }     | ${ '[^/a]' }      | ${ 4 }
        ${ '[^a]' }     | ${ '[^/a]' }      | ${ 4 }
        ${ '[]^]' }     | ${ '[\\]\\^]' }   | ${ 4 }
        ${ '[\\]]' }    | ${ '[\\]]' }      | ${ 4 }
        ${ '[abc' }     | ${ '\\[' }        | ${ 1 }
    `('should compile the class of $glob to $source', ({ glob, source, next }: any) => {
        expect(compileClass(glob, 0)).toEqual([ source, next ]);
    });
});

describe('segmentEnd', () => {
    test.each`
        glob                        | expected
        ${ 'src/index.ts' }     | ${ 3 }
        ${ 'index.ts' }         | ${ 8 }
        ${ 'a\\/b/c' }          | ${ 4 }
    `('should end the segment of $glob at $expected', ({ glob, expected }: any) => {
        expect(segmentEnd(glob, 0)).toBe(expected);
    });
});

describe('compileFragment', () => {
    test.each`
        glob            | start         | alt               | expected
        ${ '*.ts' } | ${ true }     | ${ 0 }            | ${ '(?!\\.)[^/]*\\.ts' }
        ${ '*.ts' } | ${ false }    | ${ 0 }            | ${ '[^/]*\\.ts' }
        ${ 'a,b' }  | ${ false }    | ${ Char.Comma }   | ${ 'a|b' }
        ${ 'a|b' }  | ${ false }    | ${ Char.Pipe }    | ${ 'a|b' }
        ${ 'a,b' }  | ${ false }    | ${ 0 }            | ${ 'a,b' }
        ${ 'a|b' }  | ${ false }    | ${ 0 }            | ${ 'a\\|b' }
        ${ '**' }   | ${ false }    | ${ 0 }            | ${ '[^/]*[^/]*' }
        ${ '**' }   | ${ true }     | ${ Char.Pipe }    | ${ '(?!\\.)[^/]*(?!\\.)[^/]*' }
    `('should compile $glob to $expected', ({ glob, start, alt, expected }: any) => {
        expect(compileFragment(glob, start, alt)).toBe(expected);
    });

    test('should suppress the leading-dot guard when dot is set', () => {
        expect(compileFragment('*.ts', true, 0, { dot: true })).toBe('[^/]*\\.ts');
    });
});

describe('globToRegExp', () => {
    describe('a wildcard after the start of a segment', () => {
        test.each`
            glob             | path                  | expected
            ${ 'src/x*.ts' } | ${ 'src/x.spec.ts' } | ${ true }
            ${ '**/index*' } | ${ 'index.spec.ts' } | ${ true }
            ${ '.env*' }     | ${ '.env.local' }    | ${ true }
            ${ 'a*' }        | ${ 'a.b' }           | ${ true }
            ${ 'a?b' }       | ${ 'a.b' }           | ${ true }
            ${ 'a[.]b' }     | ${ 'a.b' }           | ${ true }
            ${ '*' }         | ${ '.env' }          | ${ false }
            ${ 'src/*' }     | ${ 'src/.env' }      | ${ false }
            ${ '**.ts' }     | ${ '.env.ts' }       | ${ false }
        `('should give $glob against $path the result $expected', ({ glob, path, expected }) => {
            expect(globToRegExp(<string> glob).test(<string> path)).toBe(expected);
        });
    });

    test.each`
        glob                | path                      | expected
        ${ '*.ts' }     | ${ 'a.ts' }           | ${ true }
        ${ '*.ts' }     | ${ 'src/a.ts' }       | ${ false }
        ${ 'a?b' }      | ${ 'axb' }            | ${ true }
        ${ 'a?b' }      | ${ 'ab' }             | ${ false }
        ${ 'a?b' }      | ${ 'a/b' }            | ${ false }
        ${ '**/*.ts' }  | ${ 'a.ts' }           | ${ true }
        ${ '**/*.ts' }  | ${ 'src/a/b.ts' }     | ${ true }
        ${ '**/*.ts' }  | ${ 'src/a.js' }       | ${ false }
        ${ '**' }       | ${ 'a/b/c.ts' }       | ${ true }
        ${ '**/*.ts' }  | ${ '/x/a.ts' }        | ${ true }
        ${ '**/*.ts' }  | ${ 'C:/x/a.ts' }      | ${ true }
        ${ 'a**b' }     | ${ 'axxb' }           | ${ true }
        ${ 'a**b' }     | ${ 'a/b' }            | ${ false }
    `('should match $path against the wildcards of $glob as $expected', ({ glob, path, expected }: any) => {
        expect(globToRegExp(glob).test(path)).toBe(expected);
    });

    test.each`
        glob                | path                  | expected
        ${ '*.ts' }     | ${ '.a.ts' }      | ${ false }
        ${ 'src/*' }    | ${ 'src/.env' }   | ${ false }
        ${ '?b' }       | ${ '.b' }         | ${ false }
        ${ '[ab]c' }    | ${ '.c' }         | ${ false }
        ${ '**/*.ts' }  | ${ '.git/a.ts' }  | ${ false }
        ${ '.*' }       | ${ '.env' }       | ${ true }
        ${ '{.,}*' }    | ${ '.env' }       | ${ true }
        ${ '{.,}*' }    | ${ 'env' }        | ${ true }
    `('should guard the leading dot of $path against $glob as $expected', ({ glob, path, expected }: any) => {
        expect(globToRegExp(glob).test(path)).toBe(expected);
    });

    test.each`
        glob                | path                  | expected
        ${ 'src/*' }    | ${ 'src/.env' }    | ${ true }
        ${ '**/*' }     | ${ '.git/config' } | ${ true }
    `('should match $path against $glob as $expected when dot is set', ({ glob, path, expected }: any) => {
        expect(globToRegExp(glob, { dot: true }).test(path)).toBe(expected);
    });

    test.each`
        glob                | path              | expected
        ${ '[ab].ts' }  | ${ 'a.ts' }       | ${ true }
        ${ '[a-z].ts' } | ${ 'z.ts' }       | ${ true }
        ${ '[ab].ts' }  | ${ 'c.ts' }       | ${ false }
        ${ '[ab].ts' }  | ${ 'ab.ts' }      | ${ false }
        ${ '[!a].ts' }  | ${ 'b.ts' }       | ${ true }
        ${ '[!a].ts' }  | ${ 'a.ts' }       | ${ false }
        ${ '[abc.ts' }  | ${ '[abc.ts' }    | ${ true }
    `('should match $path against the class of $glob as $expected', ({ glob, path, expected }: any) => {
        expect(globToRegExp(glob).test(path)).toBe(expected);
    });

    test.each`
        glob                | path              | expected
        ${ '*.{ts,js}' } | ${ 'x.ts' }      | ${ true }
        ${ '*.{ts,js}' } | ${ 'x.js' }      | ${ true }
        ${ '*.{ts,js}' } | ${ 'x.css' }     | ${ false }
        ${ '{a,{b,c}}' } | ${ 'c' }         | ${ true }
        ${ '{abc}' }     | ${ '{abc}' }     | ${ true }
        ${ '{abc}' }     | ${ 'abc' }       | ${ false }
    `('should match $path against the brace group of $glob as $expected', ({ glob, path, expected }: any) => {
        expect(globToRegExp(glob).test(path)).toBe(expected);
    });

    test.each`
        glob                            | path                  | expected
        ${ '@(a|b)' }               | ${ 'a' }              | ${ true }
        ${ '@(a|b)' }               | ${ 'ab' }             | ${ false }
        ${ '+(ab)' }                | ${ 'abab' }           | ${ true }
        ${ '+(ab)' }                | ${ '' }               | ${ false }
        ${ '*(ab)' }                | ${ '' }               | ${ true }
        ${ '?(a)' }                 | ${ 'a' }              | ${ true }
        ${ '?(a)' }                 | ${ 'aa' }             | ${ false }
        ${ '@(a' }                  | ${ 'a' }              | ${ true }
        ${ '!(a).js' }              | ${ 'ab.js' }          | ${ true }
        ${ '!(a).js' }              | ${ 'a.js' }           | ${ false }
        ${ '!(*.spec).ts' }         | ${ 'app.ts' }         | ${ true }
        ${ '!(*.spec).ts' }         | ${ 'app.spec.ts' }    | ${ false }
        ${ '!(*.spec|*.test).ts' }  | ${ 'app.test.ts' }    | ${ false }
        ${ '!(a)/b' }               | ${ 'x/b' }            | ${ true }
        ${ '!(a)/b' }               | ${ 'a/b' }            | ${ false }
    `('should match $path against the extglob of $glob as $expected', ({ glob, path, expected }: any) => {
        expect(globToRegExp(glob).test(path)).toBe(expected);
    });

    test.each`
        glob                | path              | expected
        ${ '!a.ts' }    | ${ '!a.ts' }      | ${ true }
        ${ '\\*.js' }   | ${ '*.js' }       | ${ true }
        ${ '\\*.js' }   | ${ 'a.js' }       | ${ false }
        ${ 'a\\' }      | ${ 'a\\' }        | ${ true }
        ${ '!(a' }      | ${ '!(a' }        | ${ true }
    `('should match $path against the literals of $glob as $expected', ({ glob, path, expected }: any) => {
        expect(globToRegExp(glob).test(path)).toBe(expected);
    });

    test('should pass the flags through to the expression', () => {
        expect(globToRegExp('src/*.ts', { flags: 'i' }).test('SRC/APP.TS')).toBe(true);
        expect(globToRegExp('src/*.ts').test('SRC/APP.TS')).toBe(false);
    });
});

describe('createMatcher', () => {
    test.each`
        globs                                   | path                      | expected
        ${ [ '**/*.ts', '!**/*.spec.ts' ] } | ${ 'src/app.ts' }      | ${ true }
        ${ [ '**/*.ts', '!**/*.spec.ts' ] } | ${ 'src/app.spec.ts' } | ${ false }
        ${ [ '**/*.ts', '!**/*.spec.ts' ] } | ${ 'src/app.js' }      | ${ false }
        ${ [ '!**/*.spec.ts' ] }            | ${ 'src/app.js' }      | ${ true }
        ${ [ '!**/*.spec.ts' ] }            | ${ 'app.spec.ts' }     | ${ false }
        ${ [ '!!*.ts' ] }                   | ${ 'a.ts' }            | ${ true }
        ${ [ '!(a).ts' ] }                  | ${ 'b.ts' }            | ${ true }
        ${ [ '!(a).ts' ] }                  | ${ 'a.ts' }            | ${ false }
    `('should judge $path against $globs as $expected', ({ globs, path, expected }: any) => {
        expect(createMatcher(globs)(path)).toBe(expected);
    });

    test('should compile every pattern with the given options', () => {
        expect(createMatcher([ 'src/*.ts' ], { flags: 'i' })('SRC/APP.TS')).toBe(true);
    });
});

describe('collectFiles', () => {
    let root: string;
    const files = [ 'readme.md', 'src/index.ts', 'src/index.spec.ts', '.git/config' ];

    beforeEach(() => {
        root = mkdtempSync(join(tmpdir(), 'xjet-glob-'));
        for (const file of files) {
            mkdirSync(join(root, file, '..'), { recursive: true });
            writeFileSync(join(root, file), '');
        }
    });

    afterEach(() => {
        rmSync(root, { recursive: true, force: true });
    });

    test('should collect the matched files as paths relative to the base', () => {
        expect(collectFiles(root, [ '**/*.ts', '!**/*.spec.ts' ])).toEqual([ 'src/index.ts' ]);
    });

    test('should collect every file outside the dot directories for a catch-all glob', () => {
        expect(collectFiles(root, [ '**/*' ]).sort()).toEqual([ 'readme.md', 'src/index.spec.ts', 'src/index.ts' ]);
    });

    test('should return nothing for a base it cannot read', () => {
        expect(collectFiles(join(root, 'missing'), [ '**/*' ])).toEqual([]);
    });

    test('should prune a dot directory unless a pattern spells the dot', () => {
        expect(collectFiles(root, [ '**/config' ])).toEqual([]);
        expect(collectFiles(root, [ '.git/*' ])).toEqual([ '.git/config' ]);
    });

    test('should walk a dot directory a pattern names further down', () => {
        expect(collectFiles(root, [ '**/.git/*' ])).toEqual([ '.git/config' ]);
    });

    test('should descend into a dot directory when dot is set', () => {
        expect(collectFiles(root, [ '**/config' ], { dot: true })).toEqual([ '.git/config' ]);
    });
});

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
        ${ 'src/@(a|b).ts' }    | ${ true }
        ${ 'src/+(a).ts' }      | ${ true }
        ${ 'src/!(a).ts' }      | ${ true }
        ${ 'src/a@b.ts' }       | ${ false }
        ${ 'src/a!.ts' }        | ${ false }
        ${ 'src/a.spec.ts' }    | ${ false }
        ${ 'src/nested' }       | ${ false }
    `('should judge $value as glob: $expected', ({ value, expected }: any) => {
        expect(isGlob(value)).toBe(expected);
    });
});

describe('matcher', () => {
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
        expect(matcher([ glob ])(path)).toBe(expected);
    });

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

    test('should keep a glob wildcard from matching a leading dot', () => {
        const matches = matcher([ '*' ]);

        expect(matches('readme.md')).toBe(true);
        expect(matches('.env')).toBe(false);
    });

    test('should match a dot file the glob names with its dot', () => {
        expect(matcher([ '.env' ])('.env')).toBe(true);
        expect(matcher([ '.*' ])('.env')).toBe(true);
    });

    test('should match a file through an extglob', () => {
        const matches = matcher([ 'src/@(a|b).ts' ]);

        expect(matches('src/a.ts')).toBe(true);
        expect(matches('src/c.ts')).toBe(false);
    });
});
