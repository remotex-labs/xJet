/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { xJetConfig } from '../src/index';

/**
 * Config
 */

export default {
    build: {
        external: [ 'esbuild', 'oxc-parser' ],
        define: {
            __VERSION: JSON.stringify('0.0.0-spec')
        }
    }
} satisfies xJetConfig;
