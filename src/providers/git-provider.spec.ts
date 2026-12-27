/**
 * Imports
 */

import { tmpdir } from 'os';
import { join } from 'path';
import { execFileSync } from 'child_process';
import { changedFiles } from '@providers/git.provider';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs';

/**
 * Tests
 */

// Runs git in the folder, with a fixed identity so a commit works on any machine
const git = (cwd: string, ...args: Array<string>): string =>
    execFileSync('git', [ '-c', 'user.name=xjet', '-c', 'user.email=xjet@example.com', ...args ], { cwd, encoding: 'utf8' });

describe('changedFiles', () => {
    let root: string;

    beforeEach(() => {
        root = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-git-')));
        git(root, 'init', '-q');
        writeFileSync(join(root, '.gitignore'), 'ignored.ts\n');
        for (const file of [ 'a.ts', 'b.ts', 'c.ts' ]) writeFileSync(join(root, file), '1');
        git(root, 'add', '.');
        git(root, 'commit', '-q', '-m', 'first');
    });

    afterEach(() => rmSync(root, { recursive: true, force: true }));

    test('should list the staged, the unstaged, and the untracked files, without the ignored ones', () => {
        writeFileSync(join(root, 'a.ts'), '2');
        writeFileSync(join(root, 'b.ts'), '2');
        git(root, 'add', 'b.ts');
        writeFileSync(join(root, 'new.ts'), '1');
        writeFileSync(join(root, 'ignored.ts'), '1');

        expect([ ...changedFiles(undefined, root) ].sort()).toEqual([ 'a.ts', 'b.ts', 'new.ts' ].map(file => join(root, file)));
    });

    test('should add the files of the commits after a ref', () => {
        writeFileSync(join(root, 'c.ts'), '2');
        git(root, 'commit', '-q', '-am', 'second');

        expect([[ ...changedFiles(undefined, root) ], [ ...changedFiles('HEAD~1', root) ]]).toEqual([[], [ join(root, 'c.ts') ]]);
    });

    test('should name git in the error of a folder outside a repository', () => {
        const outside = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-plain-')));

        try {
            expect(() => changedFiles(undefined, outside)).toThrow('Changed files need git:');
        } finally {
            rmSync(outside, { recursive: true, force: true });
        }
    });
});
