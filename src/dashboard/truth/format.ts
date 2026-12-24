// dashboard/truth/format.ts — deterministic duration formatting for Truth views.
import { isNumber } from '@presource/core';

const trimDecimal = (value: number): string =>
    value.toFixed(2).replace(/\.0+$|(\.\d*?)0+$/, '$1').replace(/\.$/, '');

/**
 * Format a millisecond measurement without a timer or locale-dependent output.
 * Sub-second values stay in ms so short grader/execution records remain useful;
 * longer values use seconds and then minutes with at most two decimal places.
 */
export const formatElapsedMs = (value: number | null | undefined): string => {
    if (!isNumber(value) || !Number.isFinite(value) || value < 0) return '—';
    const milliseconds = Math.round(value);
    if (milliseconds < 1000) return `${milliseconds} ms`;
    const totalSeconds = milliseconds / 1000;
    if (totalSeconds < 60) return `${trimDecimal(totalSeconds)}s`;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds - minutes * 60;
    return `${minutes}m ${trimDecimal(seconds)}s`;
};
