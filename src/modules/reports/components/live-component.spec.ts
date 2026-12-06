/**
 * Imports
 */

import { Live } from '@reports/components/live.component';

/**
 * Tests
 */

describe('Live', () => {
    const paint = (live: Live, w: number, h: number): Array<string> => {
        const lines: Array<string> = [];
        live.host = <any> {
            invalidate: (): void => undefined,
            text: (x: number, y: number, text: string): number => {
                lines[y] = text;

                return x + text.length;
            }
        };
        live.set({ x: 0, y: 0, w, h });
        live.draw();

        return lines;
    };

    describe('draw', () => {
        test('should paint the text that the render function returns for the current width', () => {
            const render = xJet.fn(() => 'one\ntwo');

            expect(paint(new Live(render), 10, 5)).toEqual([ 'one', 'two' ]);
            expect(render).toHaveBeenCalledWith(10);
        });

        test('should wrap long lines to the width', () => {
            expect(paint(new Live(() => 'abcdef'), 3, 5)).toEqual([ 'abc', 'def' ]);
        });

        test('should cut the text to the height', () => {
            expect(paint(new Live(() => 'a\nb\nc\nd'), 10, 2)).toEqual([ 'a', 'b' ]);
        });
    });
});
