/**
 * Imports
 */

import { sandboxExecute } from '@services/vm.service';

/**
 * Tests
 */

describe('sandboxExecute', () => {
    test('should expose the sandbox values as globals, and give back the host intrinsics', () => {
        const module = { exports: {} };

        expect(sandboxExecute('module.exports = new RegExp(name)', { module, name: 'a' })).toBeInstanceOf(RegExp);
        expect(module.exports).toBeInstanceOf(RegExp);
    });

    test('should keep the console output from the host when isolated', () => {
        const log = xJet.spyOn(console, 'log');
        sandboxExecute('console.log("noisy")', {}, {}, true);

        expect(log).not.toHaveBeenCalled();
    });
});
