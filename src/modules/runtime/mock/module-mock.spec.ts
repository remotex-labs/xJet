/**
 * Imports
 */

import { mockModule, moduleStub } from '@runtime/mock/module.mock';

/**
 * Tests
 */

let counter = 0;
const uniqueId = (): string => `./module-${ ++counter }`;

describe('mockModule', () => {
    test('should not run the factory when it registers', () => {
        const factory = xJet.fn(() => ({}));
        mockModule(uniqueId(), factory);

        expect(factory).not.toHaveBeenCalled();
    });

    test('should replace an earlier factory for the same id', () => {
        const id = uniqueId();
        mockModule(id, () => ({ value: 'first' }));
        mockModule(id, () => ({ value: 'second' }));

        expect((<any> moduleStub(id, { value: 'real' })).value).toBe('second');
    });
});

describe('moduleStub', () => {
    test('should read the real values when the id is not mocked', () => {
        const stub = <any> moduleStub(uniqueId(), { value: 1, read: () => 'real' });

        expect(stub.value).toBe(1);
        expect(stub.read()).toBe('real');
    });

    test('should run the factory lazily, once, with the real module', () => {
        const id = uniqueId();
        const actual = { a: 1, b: 2 };
        const factory = xJet.fn((real: any) => ({ ...real, b: 20 }));
        mockModule(id, factory);
        const stub = <any> moduleStub(id, actual);

        expect(factory).not.toHaveBeenCalled();
        expect(stub.a).toBe(1);
        expect(stub.b).toBe(20);
        expect(stub.b).toBe(20);
        expect(factory).toHaveBeenCalledTimes(1);
        expect(factory).toHaveBeenCalledWith(actual);
    });

    test('should see a factory registered after the stub was built', () => {
        const id = uniqueId();
        const stub = <any> moduleStub(id, { value: 'real' });
        mockModule(id, () => ({ value: 'late' }));

        expect(stub.value).toBe('late');
    });

    test('should read undefined for an export that the factory leaves out', () => {
        const id = uniqueId();
        mockModule(id, () => ({ kept: true }));
        const stub = <any> moduleStub(id, { kept: false, dropped: 'x' });

        expect(stub.kept).toBe(true);
        expect(stub.dropped).toBeUndefined();
    });

    test('should expose one enumerable getter per real export, but no new ones', () => {
        const id = uniqueId();
        mockModule(id, () => ({ a: 'A', extra: 'E' }));
        const stub = <any> moduleStub(id, { a: 1, b: 2 });

        expect(Object.keys(stub)).toEqual([ 'a', 'b' ]);
        expect(Object.getOwnPropertyDescriptor(stub, 'a')?.get).toEqual(expect.any(Function));
        expect(stub.extra).toBeUndefined();
    });

    test('should forward symbol keys and mark __esModule', () => {
        const id = uniqueId();
        const key = Symbol('key');
        const stub = <any> moduleStub(id, { [key]: 'symbol', __esModule: true });

        expect(stub[key]).toBe('symbol');
        expect(stub.__esModule).toBe(true);
    });

    test('should call the real function of a function-valued module that is not mocked', () => {
        const actual = xJet.fn((a: number, b: number) => a + b);
        const stub = <any> moduleStub(uniqueId(), actual);

        expect(stub(1, 2)).toBe(3);
        expect(actual).toHaveBeenCalledWith(1, 2);
    });

    test('should call the default export of the replacement for a function-valued module', () => {
        const id = uniqueId();
        mockModule(id, () => ({ default: () => 'mocked default' }));
        const stub = <any> moduleStub(id, () => 'real');

        expect(stub()).toBe('mocked default');
    });

    test('should call a replacement that is itself a function', () => {
        const id = uniqueId();
        const replacement = xJet.fn(function (this: unknown) {
            return this;
        });
        mockModule(id, () => <any> replacement);
        const stub = <any> moduleStub(id, () => 'real');
        const context = { stub };

        expect(context.stub()).toBe(context);
        expect(replacement).toHaveBeenCalledTimes(1);
    });
});
