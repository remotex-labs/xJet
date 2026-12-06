/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { xJetConfig } from '@remotex-labs/xjet';

/**
 * Config
 */

export default {
    build: {
        platform: 'node',
        external: [
            'esbuild',
            '@remotex-labs/xjet-coverage'
        ]
    }
} satisfies xJetConfig;
