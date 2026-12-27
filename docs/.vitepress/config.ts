/**
 * Imports
 */

import { defineVersionedConfig } from '@viteplus/versions';

/**
 * Doc config
 */

export default defineVersionedConfig({
    title: 'xJet',
    base: '/xJet/',
    description: 'A fast TypeScript test runner with workers, coverage, and mocks',
    head: [
        [ 'link', { rel: 'icon', type: 'image/png', href: '/xJet/logo.png' }],
        [ 'meta', { name: 'theme-color', content: '#ff7e17' }],
        [ 'script', { async: '', src: 'https://www.googletagmanager.com/gtag/js?id=G-LZ4KRNH629' }],
        [
            'script', {},
            'window.dataLayer = window.dataLayer || [];function gtag(){ dataLayer.push(arguments); }gtag(\'js\', new Date());gtag(\'config\', \'G-LZ4KRNH629\');'
        ]
    ],
    versionsConfig: {
        current: 'v2.1.x',
        versionSwitcher: false
    },
    themeConfig: {
        logo: '/logo.png',

        search: {
            provider: 'local'
        },

        nav: [
            { text: 'Home', link: '/' },
            { text: 'Guide', link: '/guide' },
            { component: 'VersionSwitcher' }
        ],

        sidebar: {
            root: [
                { text: 'Getting Started', link: '/guide' },
                { text: 'Release Notes', link: '/release' },
                { text: 'Log', link: '/log' },
                {
                    text: 'Configuration',
                    collapsed: false,
                    items: [
                        { text: 'CLI Options', link: '/configuration/cli' },
                        { text: 'Configuration File', link: '/configuration/file' },
                        { text: 'Reporters', link: '/configuration/output' },
                        { text: 'Coverage', link: '/configuration/coverage' },
                        { text: 'Remote Runners', link: '/configuration/runners' }
                    ]
                },
                {
                    text: 'Test files',
                    collapsed: false,
                    items: [
                        { text: 'Tests', link: '/tests/test' },
                        { text: 'Describe', link: '/tests/describe' },
                        { text: 'Hooks', link: '/tests/hooks' },
                        { text: 'Each', link: '/tests/each' }
                    ]
                },
                {
                    text: 'Mocks',
                    collapsed: false,
                    items: [
                        { text: 'Function', link: '/mocks/fn' },
                        { text: 'Mock', link: '/mocks/mock' },
                        { text: 'Spy', link: '/mocks/spy' },
                        { text: 'Stubs', link: '/mocks/stubs' },
                        { text: 'Timer', link: '/mocks/timer' }
                    ]
                },
                {
                    text: 'Matchers',
                    collapsed: false,
                    items: [
                        { text: 'Equality', link: '/xjet-expect/equality' },
                        { text: 'Number', link: '/xjet-expect/number' },
                        { text: 'String', link: '/xjet-expect/string' },
                        { text: 'Object', link: '/xjet-expect/object' },
                        { text: 'Functions', link: '/xjet-expect/functions' },
                        { text: 'Mock', link: '/xjet-expect/mock' },
                        { text: 'Asymmetric', link: '/xjet-expect/asymmetric' },
                        { text: 'Snapshot', link: '/xjet-expect/snapshot' },
                        { text: 'Modifiers', link: '/xjet-expect/modifiers' }
                    ]
                }
            ],
            'v2.0.x': [
                { text: 'Getting Started', link: '/guide' },
                { text: 'Release Notes', link: '/release' },
                { text: 'Log', link: '/log' },
                {
                    text: 'Configuration',
                    collapsed: false,
                    items: [
                        { text: 'CLI Options', link: '/configuration/cli' },
                        { text: 'Configuration File', link: '/configuration/file' },
                        { text: 'Reporters', link: '/configuration/output' },
                        { text: 'Coverage', link: '/configuration/coverage' },
                        { text: 'Remote Runners', link: '/configuration/runners' }
                    ]
                },
                {
                    text: 'Test files',
                    collapsed: false,
                    items: [
                        { text: 'Tests', link: '/tests/test' },
                        { text: 'Describe', link: '/tests/describe' },
                        { text: 'Hooks', link: '/tests/hooks' },
                        { text: 'Each', link: '/tests/each' }
                    ]
                },
                {
                    text: 'Mocks',
                    collapsed: false,
                    items: [
                        { text: 'Function', link: '/mocks/fn' },
                        { text: 'Mock', link: '/mocks/mock' },
                        { text: 'Spy', link: '/mocks/spy' },
                        { text: 'Stubs', link: '/mocks/stubs' },
                        { text: 'Timer', link: '/mocks/timer' }
                    ]
                },
                {
                    text: 'Matchers',
                    collapsed: false,
                    items: [
                        { text: 'Equality', link: '/xjet-expect/equality' },
                        { text: 'Number', link: '/xjet-expect/number' },
                        { text: 'String', link: '/xjet-expect/string' },
                        { text: 'Object', link: '/xjet-expect/object' },
                        { text: 'Functions', link: '/xjet-expect/functions' },
                        { text: 'Mock', link: '/xjet-expect/mock' },
                        { text: 'Asymmetric', link: '/xjet-expect/asymmetric' },
                        { text: 'Snapshot', link: '/xjet-expect/snapshot' },
                        { text: 'Modifiers', link: '/xjet-expect/modifiers' }
                    ]
                }
            ],
            'v1.5.x': [
                { text: 'Getting Started', link: '/guide' },
                { text: 'Release Notes', link: '/release' },
                { text: 'Log', link: '/log' },
                {
                    text: 'Configuration',
                    collapsed: false,
                    items: [
                        { text: 'CLI Options', link: '/configuration/cli' },
                        { text: 'Configuration File', link: '/configuration/file' }
                    ]
                },
                {
                    text: 'Test files',
                    collapsed: false,
                    items: [
                        { text: 'Each', link: '/tests/each' },
                        { text: 'Tests', link: '/tests/test' },
                        { text: 'Hooks', link: '/tests/hooks' },
                        { text: 'Describe', link: '/tests/describe' }
                    ]
                },
                {
                    text: 'Mocks',
                    collapsed: false,
                    items: [
                        { text: 'Spy', link: '/mocks/spy' },
                        { text: 'Mock', link: '/mocks/mock' },
                        { text: 'Timer', link: '/mocks/timer' },
                        { text: 'Function', link: '/mocks/fn' }
                    ]
                },
                {
                    text: 'Advanced',
                    collapsed: false,
                    items: [{ text: 'External Runners', link: '/configuration/external-runners' }]
                },
                {
                    text: 'Matchers',
                    collapsed: false,
                    items: [
                        { text: 'Mock', link: '/xjet-expect/mock' },
                        { text: 'Number', link: '/xjet-expect/number' },
                        { text: 'Object', link: '/xjet-expect/object' },
                        { text: 'String', link: '/xjet-expect/string' },
                        { text: 'Equality', link: '/xjet-expect/equality' },
                        { text: 'Functions', link: '/xjet-expect/functions' }
                    ]
                }
            ],
            'v1.1.x': [
                { text: 'Getting Started', link: '/guide' },
                { text: 'Release Notes', link: '/release' },
                { text: 'Log', link: '/log' },
                {
                    text: 'Configuration',
                    collapsed: false,
                    items: [
                        { text: 'CLI Options', link: '/configuration/cli' },
                        { text: 'Configuration File', link: '/configuration/file' }
                    ]
                },
                {
                    text: 'Test files',
                    collapsed: false,
                    items: [
                        { text: 'Each', link: '/tests/each' },
                        { text: 'Tests', link: '/tests/test' },
                        { text: 'Hooks', link: '/tests/hooks' },
                        { text: 'Describe', link: '/tests/describe' }
                    ]
                },
                {
                    text: 'Mocks',
                    collapsed: false,
                    items: [
                        { text: 'Spy', link: '/mocks/spy' },
                        { text: 'Mock', link: '/mocks/mock' },
                        { text: 'Timer', link: '/mocks/timer' },
                        { text: 'Function', link: '/mocks/fn' }
                    ]
                },
                {
                    text: 'Advanced',
                    collapsed: false,
                    items: [{ text: 'External Runners', link: '/configuration/external-runners' }]
                },
                {
                    text: 'Matchers',
                    collapsed: false,
                    items: [
                        { text: 'Mock', link: '/xjet-expect/mock' },
                        { text: 'Number', link: '/xjet-expect/number' },
                        { text: 'Object', link: '/xjet-expect/object' },
                        { text: 'String', link: '/xjet-expect/string' },
                        { text: 'Equality', link: '/xjet-expect/equality' },
                        { text: 'Functions', link: '/xjet-expect/functions' }
                    ]
                }
            ],
            'v1.0.x': [
                { text: 'Getting Started', link: '/guide' },
                { text: 'Release Notes', link: '/release' },
                { text: 'Log', link: '/log' },
                {
                    text: 'Configuration',
                    collapsed: false,
                    items: [
                        { text: 'CLI Options', link: '/configuration/cli' },
                        { text: 'Configuration File', link: '/configuration/file' }
                    ]
                },
                {
                    text: 'Test files',
                    collapsed: false,
                    items: [
                        { text: 'Each', link: '/tests/each' },
                        { text: 'Tests', link: '/tests/test' },
                        { text: 'Hooks', link: '/tests/hooks' },
                        { text: 'Describe', link: '/tests/describe' }
                    ]
                },
                {
                    text: 'Mocks',
                    collapsed: false,
                    items: [
                        { text: 'Spy', link: '/mocks/spy' },
                        { text: 'Mock', link: '/mocks/mock' },
                        { text: 'Function', link: '/mocks/fn' }
                    ]
                },
                {
                    text: 'Advanced',
                    collapsed: false,
                    items: [{ text: 'External Runners', link: '/configuration/external-runners' }]
                },
                {
                    text: 'Matchers',
                    collapsed: false,
                    items: [
                        { text: 'Mock', link: '/xjet-expect/mock' },
                        { text: 'Number', link: '/xjet-expect/number' },
                        { text: 'Object', link: '/xjet-expect/object' },
                        { text: 'String', link: '/xjet-expect/string' },
                        { text: 'Equality', link: '/xjet-expect/equality' },
                        { text: 'Functions', link: '/xjet-expect/functions' }
                    ]
                }
            ]
        },

        socialLinks: [
            { icon: 'github', link: 'https://github.com/remotex-labs/xJet' },
            { icon: 'npm', link: 'https://www.npmjs.com/package/@remotex-labs/xjet' }
        ],

        docFooter: {
            prev: false,
            next: false
        },

        footer: {
            message: 'Released under the Mozilla Public License 2.0',
            copyright: `Copyright © ${ new Date().getFullYear() } @remotex-labs/xjet Contributors`
        }
    }
});
