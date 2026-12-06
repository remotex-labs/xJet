/**
 * Imports
 */

import { runInNewContext } from 'node:vm';
import { decodeMessage, encodeError, encodeEvent } from '@components/protocol.component';

/**
 * Tests
 */

describe('encodeEvent', () => {
    test('should tag an event with its suite as JSON', () => {
        const text = encodeEvent('s1', { kind: 'start', path: [ 'a' ], name: 'b' });

        expect(JSON.parse(text)).toEqual({ suite: 's1', event: { kind: 'start', path: [ 'a' ], name: 'b' } });
    });
});

describe('encodeError', () => {
    test('should end the suite with the error', () => {
        const error = new TypeError('bad');
        const { suite, event } = JSON.parse(encodeError(error, 's1'));

        expect(suite).toBe('s1');
        expect(event).toEqual({ kind: 'done', duration: 0, errors: [{ name: 'TypeError', message: 'bad', stack: error.stack }] });
    });

    test('should keep the name and message of an error from another realm', () => {
        const error = runInNewContext('new RangeError("far")');
        const { event } = JSON.parse(encodeError(error, 's1'));

        expect(event.errors[0]).toEqual(expect.objectContaining({ name: 'RangeError', message: 'far' }));
    });

    test('should describe a thrown value that is not an error', () => {
        const { event } = JSON.parse(encodeError('just text', 's1'));

        expect(event.errors).toEqual([{ name: 'Error', message: 'just text' }]);
    });
});

describe('decodeMessage', () => {
    test('should read a message from text or bytes', () => {
        const text = encodeEvent('s1', { kind: 'done', duration: 1, errors: [] });

        expect(decodeMessage(text)?.suite).toBe('s1');
        expect(decodeMessage(new TextEncoder().encode(text))?.event.kind).toBe('done');
    });

    test.each([ 'not json', '{"suite":1,"event":{"kind":"done"}}', '{"suite":"s1"}', 'null' ])('should give undefined for %s', (data) => {
        expect(decodeMessage(data)).toBeUndefined();
    });
});
