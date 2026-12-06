/**
 * Imports
 */

import { Node, wrap } from '@remotex-labs/xansi';

/**
 * A node that paints whatever a function returns, read again on every frame.
 *
 * @remarks
 * The text may span several lines, each wrapped to the width of the node, and lines past its height are cut.
 * Since the text is read when the node draws, the node never goes stale and needs no update of its own.
 *
 * @example
 * ```ts
 * const header = new Live(width => `running in ${ elapsed() }s`).set({ height: 1 });
 * ```
 *
 * @since 2.0.0
 */

export class Live extends Node {
    /**
     * Creates the node.
     *
     * @param render - Returns the text for the current width
     *
     * @since 2.0.0
     */

    constructor(private readonly render: (width: number) => string) {
        super();
    }

    /**
     * Paints the text, wrapped to the width and cut to the height.
     *
     * @since 2.0.0
     */

    draw(): void {
        const lines = this.render(this.w).split('\n').flatMap(line => wrap(line, Math.max(1, this.w)));
        for (let row = 0; row < Math.min(this.h, lines.length); row++) this.line(row, lines[row]);
    }
}
