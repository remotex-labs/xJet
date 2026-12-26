/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainModule } from '@components/entry.component';
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

describe('isMainModule', () => {
    let folder: string;
    let file: string;

    beforeEach(() => {
        folder = realpathSync(mkdtempSync(join(tmpdir(), 'xjet-entry-')));
        file = join(folder, 'index.js');
        writeFileSync(file, '');
    });

    afterEach(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    test('should be true when Node.js was started with the module', () => {
        expect(isMainModule(pathToFileURL(file).href, file)).toBe(true);
    });

    test('should be true when Node.js was started through a link, as node_modules/.bin starts a command', () => {
        const link = join(folder, 'xjet');
        symlinkSync(file, link);

        expect(isMainModule(pathToFileURL(file).href, link)).toBe(true);
    });

    test('should be false when another script imported the module', () => {
        const other = join(folder, 'other.js');
        writeFileSync(other, '');

        expect(isMainModule(pathToFileURL(file).href, other)).toBe(false);
    });

    test('should be false without a script or for a path that does not exist', () => {
        expect(isMainModule(pathToFileURL(file).href, undefined)).toBe(false);
        expect(isMainModule(pathToFileURL(file).href, join(folder, 'missing.js'))).toBe(false);
    });
});
