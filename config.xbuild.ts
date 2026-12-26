/**
 * Import will remove at compile time
 */

import type { xBuildConfig } from '@remotex-labs/xbuild';

/**
 * Imports
 */

import { version } from 'process';
import pkg from './package.json' with { type: 'json' };

/**
 * Config build
 */

export const config: xBuildConfig = {
    common: {
        esbuild: {
            bundle: true,
            minify: true,
            target: [ `node${ version.slice(1) }` ],
            outdir: 'dist',
            format: 'esm',
            platform: 'node',
            packages: 'external',
            keepNames: true,
            sourcemap: 'linked',
            sourceRoot: `https://github.com/remotex-lab/xJet/tree/v${ pkg.version }/`
        }
    },
    variants: {
        // cli: {
        //     declaration: false,
        //     define: {
        //         __VERSION: pkg.version
        //     },
        //     esbuild: {
        //         entryPoints: {
        //             'bash': 'src/bash.ts',
        //             'worker': 'src/worker.ts'
        //         }
        //     }
        // },
        // remote: {
        //     declaration: false,
        //     esbuild: {
        //         format: 'iife',
        //         platform: 'neutral',
        //         packages: 'bundle',
        //         sourcemap: false,
        //         entryPoints: {
        //             'remote': 'src/remote.ts'
        //         }
        //     }
        // },
        runtime: {
            declaration: false,
            esbuild: {
                format: 'iife',
                platform: 'neutral',
                packages: 'bundle',
                sourcemap: false,
                globalName: '__xJetRuntime',
                entryPoints: {
                    'runtime': 'src/modules/runtime/index.ts'
                }
            }
        },
        index: {
            define: {
                __VERSION: pkg.version
            },
            esbuild: {
                // A banner, not a line of src/index.ts, so the shebang stays out of the bundled index.d.ts
                banner: { js: '#!/usr/bin/env node' },
                entryPoints: {
                    'index': 'src/index.ts',
                    'worker': 'src/worker.ts'
                }
            }
        }
    }
};
