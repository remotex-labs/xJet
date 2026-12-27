/**
 * Imports
 */

import { dedent, SnapshotService } from '@runtime/services/snapshot.service';

/**
 * Tests
 */

describe('SnapshotService', () => {
    describe('obsolete', () => {
        test('should list the stored snapshots that no test checked, and keep those of the unfinished tests', () => {
            const snapshots = new SnapshotService({ 'kept 1': '1', 'old 1': '1', 'old: label 1': '1', 'failed 1': '1', 'failed: label 1': '1' });
            snapshots.match('kept', 1);

            expect(snapshots.obsolete([ 'failed' ])).toEqual([ 'old 1', 'old: label 1' ]);
        });
    });

    describe('match', () => {
        test('should write a missing snapshot, keyed by the test name and a counter', () => {
            const snapshots = new SnapshotService();
            snapshots.match('math > adds', 3);
            snapshots.match('math > adds', 'x', 'label');

            expect(snapshots.entries).toEqual([{ key: 'math > adds 1', value: '3' }, { key: 'math > adds: label 1', value: '"x"' }]);
        });

        test('should pass a matching snapshot without writing it', () => {
            const snapshots = new SnapshotService({ 'math > adds 1': '3' });
            snapshots.match('math > adds', 3);

            expect(snapshots.entries).toEqual([]);
        });

        test('should fail a snapshot that does not match, with a diff', () => {
            const snapshots = new SnapshotService({ 'math > adds 1': '3' });

            expect(() => snapshots.match('math > adds', 4)).toThrow('Snapshot "math > adds 1" does not match.');
        });

        test('should rewrite a snapshot that does not match when update is on', () => {
            const snapshots = new SnapshotService({ 'math > adds 1': '3' }, true);
            snapshots.match('math > adds', 4);

            expect(snapshots.entries).toEqual([{ key: 'math > adds 1', value: '4' }]);
        });
    });

    describe('matchInline', () => {
        test('should record a call without a snapshot at its place', () => {
            const snapshots = new SnapshotService();
            snapshots.matchInline('abc', undefined, [ 40, 19 ]);

            expect(snapshots.inline).toEqual([{ line: 40, column: 19, value: '"abc"' }]);
        });

        test('should compare without the indentation of the call', () => {
            const snapshots = new SnapshotService();
            snapshots.matchInline({ a: 1 }, '\n            Object {\n              a: 1\n            }\n        ', [ 1, 1 ]);

            expect(snapshots.inline).toEqual([]);
            expect(() => snapshots.matchInline({ a: 2 }, 'Object {\n  a: 1\n}', [ 1, 1 ])).toThrow('Inline snapshot does not match.');
        });
    });
});

describe('dedent', () => {
    test('should remove the shared indentation and the blank lines around the text', () => {
        expect(dedent('\n    Object {\n      a: 1\n    }\n  ')).toBe('Object {\n  a: 1\n}');
    });
});
