/**
 * Imports
 */

import { strip, xterm } from '@remotex-labs/xansi';
import { banner } from '@components/banner.component';

/**
 * Tests
 */

describe('banner', () => {
    test('should draw the xJet logo', () => {
        const lines = strip(banner()).split('\n');

        expect(lines.slice(1, 7)).toEqual([
            '         ___        _',
            '        |_  |      | |',
            '__  __    | |  ___ | |_',
            '\\ \\/ /    | | / _ \\| __|',
            ' >  < /\\__/ /|  __/| |_',
            '/_/\\_\\\\____/  \\___| \\__|'
        ]);
    });

    test('should show the version that the build defines', () => {
        expect(strip(banner())).toContain(`\nVersion: ${ __VERSION }\n`);
    });

    test('should color the logo burnt orange and the version bright pink, as xBuild does', () => {
        const text = banner();
        const logo = strip(text).split('\nVersion:')[0];

        expect(text.startsWith(xterm.burntOrange(logo))).toBe(true);
        expect(text).toContain(xterm.brightPink(__VERSION));
    });

    test('should end with a blank line, so the next output starts apart from it', () => {
        expect(banner().endsWith('\n\n')).toBe(true);
    });

    test('should leave the colors out with NO_COLOR', () => {
        const global = <Record<string, unknown>> globalThis;
        global.NO_COLOR = '1';

        try {
            expect(banner()).toBe(strip(banner()));
        } finally {
            delete global.NO_COLOR;
        }
    });
});
