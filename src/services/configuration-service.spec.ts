/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { forceInject } from '@remotex-labs/xinject';
import { ConfigurationService } from '@services/configuration.service';
import { DefaultConfiguration } from '@constants/configuration.constant';

/**
 * Tests
 */

describe('ConfigurationService', () => {
    let service: ConfigurationService;

    beforeEach(() => {
        service = forceInject(ConfigurationService);
    });

    describe('getValue', () => {
        test('should start with the default configuration', () => {
            expect(service.getValue()).toBe(DefaultConfiguration);
        });

        test('should return the value the selector picks', () => {
            expect(service.getValue(config => config.timeout)).toBe(DefaultConfiguration.timeout);
        });
    });

    describe('set', () => {
        test('should replace the configuration', () => {
            const config: ConfigInterface = { ...DefaultConfiguration, timeout: 10 };
            service.set(config);

            expect(service.getValue()).toBe(config);
            expect(service.getValue(value => value.timeout)).toBe(10);
        });
    });

    describe('subscribe', () => {
        test('should hand the current configuration first and every later one after it', () => {
            const seen: Array<number> = [];
            const unsubscribe = service.subscribe(config => seen.push(config.timeout));
            service.set({ ...DefaultConfiguration, timeout: 1 });
            unsubscribe();
            service.set({ ...DefaultConfiguration, timeout: 2 });

            expect(seen).toEqual([ DefaultConfiguration.timeout, 1 ]);
        });
    });

    describe('select', () => {
        test('should emit the selected value only when it changes', () => {
            const seen: Array<boolean> = [];
            const unsubscribe = service.select(config => config.bail).subscribe(value => seen.push(value));
            service.set({ ...DefaultConfiguration, bail: false });
            service.set({ ...DefaultConfiguration, bail: true, timeout: 3 });
            service.set({ ...DefaultConfiguration, bail: true, timeout: 4 });
            unsubscribe();

            expect(seen).toEqual([ false, true ]);
        });
    });
});
