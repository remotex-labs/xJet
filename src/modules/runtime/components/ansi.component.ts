/**
 * Removes the ANSI escape sequences from text, so a test can compare what a terminal would show.
 *
 * @param text - The text, such as the captured output of a styled logger
 * @returns The text without colors, styles, cursor moves, and links
 *
 * @remarks
 * It removes the CSI sequences, such as `\x1b[31m` and `\x1b[2K`, and the OSC sequences, such as terminal links,
 * which end with a bell or with `ESC \`.
 *
 * @example
 * ```ts
 * xJet.stripAnsi('\x1b[31mred\x1b[39m'); // 'red'
 * ```
 *
 * @since 2.0.0
 */

export function stripAnsi(text: string): string {
    return text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '');
}
