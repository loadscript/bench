// dashboard/truth/format.test.ts — deterministic elapsed formatting.
import { describe, expect, it } from 'vitest';
import { formatElapsedMs } from './format';

describe('formatElapsedMs', () => {
    it('formats recorded milliseconds, seconds, and minutes exactly', () => {
        expect(formatElapsedMs(0)).toBe('0 ms');
        expect(formatElapsedMs(750)).toBe('750 ms');
        expect(formatElapsedMs(1250)).toBe('1.25s');
        expect(formatElapsedMs(2000)).toBe('2s');
        expect(formatElapsedMs(65000)).toBe('1m 5s');
    });

    it('uses the no-data sentinel for invalid measurements', () => {
        expect(formatElapsedMs(undefined)).toBe('—');
        expect(formatElapsedMs(Number.NaN)).toBe('—');
        expect(formatElapsedMs(-1)).toBe('—');
    });
});
