/**
 * Imports
 */

import { xterm } from '@remotex-labs/xansi';

/**
 * The xJet logo, in the figlet font xBuild uses.
 *
 * @since 2.0.0
 */

const LOGO = String.raw`
         ___        _
        |_  |      | |
__  __    | |  ___ | |_
\ \/ /    | | / _ \| __|
 >  < /\__/ /|  __/| |_
/_/\_\\____/  \___| \__|
`;

/**
 * Renders the logo and the version, the way xBuild greets.
 *
 * @returns The banner, ending with a blank line
 *
 * @remarks
 * The logo is burnt orange and the version bright pink, the colors of xBuild's banner.
 * `NO_COLOR` turns both off, as xAnsi does for every color.
 *
 * @example
 * ```ts
 * process.stdout.write(banner()); // the logo, then Version: 2.0.0, then a blank line
 * ```
 *
 * @since 2.0.0
 */

export function banner(): string {
    return `${ xterm.burntOrange(LOGO) }\nVersion: ${ xterm.brightPink(__VERSION) }\n\n`;
}
