/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { xJetConfig } from '@remotex-labs/xjet';

/**
 * Imports
 */

import pkg from '../package.json' with { type: 'json' };

/**
 * Config
 */

export default {
    build: {
        platform: 'node',
        define: {
            __VERSION: JSON.stringify(pkg.version)
        },
        external: [
            'esbuild',
            '@remotex-labs/xjet-coverage'
        ]
    }
} satisfies xJetConfig;
