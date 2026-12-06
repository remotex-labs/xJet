/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { xJetConfig } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { build } from 'esbuild';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

/**
 * Loads a TypeScript or JavaScript config file.
 *
 * @param file - The absolute path of the config file
 * @param cacheDir - The folder that receives the compiled config
 * @returns The default export, or an empty object when the file does not exist
 *
 * @remarks
 * The file is bundled with esbuild into an ES module inside the project's cache folder and imported from there,
 * so packages that it imports resolve from the project's `node_modules` like any other module.
 *
 * @since 2.0.0
 */

export async function loadConfigFile(file: string, cacheDir: string): Promise<xJetConfig> {
    if (!existsSync(file)) return {};

    const result = await build({
        entryPoints: [ file ],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'node',
        packages: 'external',
        logLevel: 'silent',
        sourcemap: 'inline'
    });

    mkdirSync(cacheDir, { recursive: true });
    const out = join(cacheDir, 'config.mjs');
    writeFileSync(out, result.outputFiles[0].text);
    const module = await import(`${ pathToFileURL(out).href }?t=${ Date.now() }`);

    return <xJetConfig> (module.default ?? module.config ?? {});
}
