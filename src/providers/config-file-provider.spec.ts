/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfigFile } from '@providers/config-file.provider';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

const build = xJet.fn();

xJet.mock('esbuild', (actual: Record<string, unknown>) => ({ ...actual, build }));

describe('loadConfigFile', () => {
    let folder: string;

    const compiled = (text: string): void => {
        build.mockResolvedValue(<any> { outputFiles: [{ text }] });
    };

    beforeEach(() => {
        xJet.resetAllMocks();

        folder = mkdtempSync(join(tmpdir(), 'xjet-config-'));
    });

    afterEach(() => {
        rmSync(folder, { recursive: true, force: true });
    });

    test('should return an empty object when the file does not exist', async () => {
        await expect(loadConfigFile(join(folder, 'missing.ts'), join(folder, 'cache'))).resolves.toEqual({});
        expect(existsSync(join(folder, 'cache'))).toBe(false);
    });

    test('should bundle the file as an ES module with its packages left external', async () => {
        const file = join(folder, 'config.xjet.ts');
        writeFileSync(file, '');
        compiled('export default {};');
        await loadConfigFile(file, join(folder, 'cache')).catch(() => undefined);

        expect(build).toHaveBeenCalledWith(expect.objectContaining({
            entryPoints: [ file ], bundle: true, write: false, format: 'esm', platform: 'node', packages: 'external'
        }));
    });

    test('should write the compiled config into the cache folder', async () => {
        const file = join(folder, 'config.xjet.ts');
        writeFileSync(file, '');
        compiled('export default { timeout: 42 };');
        await loadConfigFile(file, join(folder, 'nested', 'cache')).catch(() => undefined);

        expect(readFileSync(join(folder, 'nested', 'cache', 'config.mjs'), 'utf8')).toBe('export default { timeout: 42 };');
    });
});
