/**
 * Imports
 */

import { restoreAllMocks } from '@runtime/states/mock.state';
import { stubEnv, stubGlobal, unstubAll } from '@runtime/mock/stub.mock';

/**
 * Tests
 */

const global = <Record<string, unknown>> globalThis;

afterEach(() => {
    unstubAll();
});

describe('stubGlobal', () => {
    test('should install the value and hand it back', () => {
        const value = { fake: true };

        expect(stubGlobal('xJetStubbed', value)).toBe(value);
        expect(global.xJetStubbed).toBe(value);
    });

    test('should delete a global that did not exist on restore', () => {
        stubGlobal('xJetMissing', 1);
        unstubAll();

        expect(Object.hasOwn(globalThis, 'xJetMissing')).toBe(false);
    });

    test('should put back the original descriptor on restore', () => {
        Object.defineProperty(globalThis, 'xJetFixed', { value: 'real', writable: false, configurable: true, enumerable: false });
        const before = Object.getOwnPropertyDescriptor(globalThis, 'xJetFixed');

        stubGlobal('xJetFixed', 'fake');
        expect(global.xJetFixed).toBe('fake');

        unstubAll();
        expect(Object.getOwnPropertyDescriptor(globalThis, 'xJetFixed')).toEqual(before);
        delete global.xJetFixed;
    });

    test('should undo nested stubs of one global newest first', () => {
        const original = globalThis.fetch;
        stubGlobal('fetch', 'first');
        stubGlobal('fetch', 'second');
        unstubAll();

        expect(globalThis.fetch).toBe(original);
    });
});

describe('stubEnv', () => {
    const key = 'XJET_STUB_SPEC';

    test('should set a variable and remove it again when it did not exist', () => {
        delete process.env[key];
        stubEnv(key, 'on');
        expect(process.env[key]).toBe('on');

        unstubAll();
        expect(Object.hasOwn(process.env, key)).toBe(false);
    });

    test('should put back the previous value', () => {
        process.env[key] = 'before';
        stubEnv(key, 'after');
        unstubAll();

        expect(process.env[key]).toBe('before');
        delete process.env[key];
    });

    test('should remove a variable for an undefined value and restore it after', () => {
        process.env[key] = 'present';
        stubEnv(key, undefined);
        expect(Object.hasOwn(process.env, key)).toBe(false);

        unstubAll();
        expect(process.env[key]).toBe('present');
        delete process.env[key];
    });
});

describe('unstubAll', () => {
    test('should do nothing when nothing is stubbed', () => {
        expect(() => unstubAll()).not.toThrow();
    });

    test('should forget the stubs it undid', () => {
        stubGlobal('xJetOnce', 1);
        unstubAll();
        global.xJetOnce = 'kept';
        unstubAll();

        expect(global.xJetOnce).toBe('kept');
        delete global.xJetOnce;
    });
});

describe('restoreAllMocks', () => {
    test('should undo the stubs too', () => {
        stubGlobal('__xJetRestoreProbe', 1);
        stubEnv('XJET_RESTORE_PROBE', 'on');
        restoreAllMocks();

        expect([ '__xJetRestoreProbe' in globalThis, process.env.XJET_RESTORE_PROBE ]).toEqual([ false, undefined ]);
    });
});
