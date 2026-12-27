/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageFileInterface, EventType } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { EventKind, LogLevel, TestStatus } from '@constants/protocol.constant';
import { decodeEvent, encodeError, encodeEvent } from '@components/protocol.component';

/**
 * Tests
 */

const error = { name: 'AssertionError', message: 'Expected: 2\nReceived: 3', stack: 'AssertionError\n    at /app/0.js:12:7' };

describe('encodeEvent', () => {
    test('should send a passing test in 22 bytes', () => {
        expect(encodeEvent({ kind: EventKind.End, suite: 1, id: 2, status: TestStatus.Passed, duration: 0.4, errors: [] }).length).toBe(22);
    });
});

describe('encodeError', () => {
    test('should encode a done event of the suite that carries the error', () => {
        const event = decodeEvent(encodeError(new TypeError('sandbox closed'), 7));

        expect(event).toMatchObject({ kind: EventKind.Done, suite: 7, duration: 0, errors: [{ name: 'TypeError', message: 'sandbox closed' }] });
    });

    test('should encode a thrown value that is not an error', () => {
        expect(decodeEvent(encodeError('timeout', 2))).toMatchObject({ errors: [{ name: 'Error', message: 'Thrown value: "timeout"', stack: '' }] });
    });
});

describe('decodeEvent', () => {
    test.each(
        {
            case: 'a start',
            event: { kind: EventKind.Start, suite: 3, id: 5, parent: 1, describe: 0, skip: 1, only: 0, todo: 0, failing: 1, line: 42, column: 5, name: 'should read ✓' }
        },
        { case: 'a failed end', event: { kind: EventKind.End, suite: 3, id: 5, status: TestStatus.Failed, duration: 1.5, errors: [ error, { ...error, name: 'TypeError' }] } },
        { case: 'a log', event: { kind: EventKind.Log, suite: 3, id: 0, level: LogLevel.Warn, line: 9, column: 3, message: 'value is 42' } },
        { case: 'a done', event: { kind: EventKind.Done, suite: 70000, duration: 12.25, errors: [] } },
        {
            case: 'a coverage',
            event: {
                kind: EventKind.Coverage,
                suite: 3,
                files: [
                    {
                        path: '/app/a.ts',
                        meta: { statements: [[ 1, 1 ], [ 2, 5 ], [ 9, 3 ]], functions: [[ 'sign', 1, 8 ]], branches: [] },
                        statements: [ 1, 0, 70000 ],
                        functions: [ 2 ],
                        branches: []
                    },
                    {
                        path: '/app/b.ts',
                        meta: { statements: [], functions: [[ 'a', 1, 1 ], [ 'b', 2, 1 ]], branches: [[ 3, 9 ], [ 3, 14 ]] },
                        statements: [],
                        functions: [ 0, 0 ],
                        branches: [ 0, 1 ]
                    }
                ]
            }
        }
    )('should read back $case as it was sent', ({ event }) => {
        expect(decodeEvent(encodeEvent(<EventType> event))).toEqual(event);
    });

    test('should keep a lone error in a list', () => {
        const event = decodeEvent(encodeEvent({ kind: EventKind.Done, suite: 1, duration: 1, errors: [ error ] }));

        expect(event).toMatchObject({ errors: [ error ] });
    });

    test('should carry the compared values and the causes of an error, and drop the fields that an error left empty', () => {
        const cause = { name: 'Error', message: 'root', stack: '' };
        const compared = { name: 'xJetExpectError', message: 'differ', stack: '', expected: '2', actual: '1', causes: [ cause ] };
        const event = decodeEvent(encodeEvent({ kind: EventKind.Done, suite: 1, duration: 1, errors: [ compared, error ] }));

        expect(event).toMatchObject({ errors: [ compared, error ] });
        expect(Object.keys((<any> event).errors[1])).toEqual([ 'name', 'message', 'stack' ]);
    });

    test('should read back a snapshot event, with a lone entry, inline snapshot, and obsolete key kept in their lists', () => {
        const inline = [{ line: 4, column: 9, value: '"x"' }];
        const event: EventType = { kind: EventKind.Snapshot, suite: 2, entries: [{ key: 'a 1', value: '3' }], inline, obsolete: [ 'old 1' ] };

        expect(decodeEvent(encodeEvent(event))).toEqual(event);
    });

    test('should keep a lone file and a lone position in their lists', () => {
        const file: CoverageFileInterface = { path: '/app/a.ts', meta: { statements: [[ 4, 2 ]], functions: [], branches: [] }, statements: [ 1 ], functions: [], branches: [] };

        expect(decodeEvent(encodeEvent({ kind: EventKind.Coverage, suite: 1, files: [ file ] }))).toMatchObject({ files: [ file ] });
    });

    test('should read an event out of a larger buffer, as a transferred view gives it', () => {
        const bytes = encodeEvent({ kind: EventKind.Done, suite: 4, duration: 2, errors: [] });
        const view = new Uint8Array(bytes.length + 8);
        view.set(bytes, 8);

        expect(decodeEvent(view.subarray(8))).toEqual({ kind: EventKind.Done, suite: 4, duration: 2, errors: [] });
    });

    test.each`
        case                    | data
        ${ 'text' }             | ${ 'hello' }
        ${ 'an unknown kind' }  | ${ new Uint8Array([ 9, 0, 0 ]) }
        ${ 'a truncated event' }| ${ new Uint8Array([ EventKind.End, 1 ]) }
        ${ 'no bytes' }         | ${ new Uint8Array(0) }
    `('should give undefined for $case', ({ data }: any) => {
        expect(decodeEvent(data)).toBeUndefined();
    });
});
