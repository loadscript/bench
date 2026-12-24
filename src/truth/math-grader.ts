import { parseTruthAnswerResponse } from './answer';
import type { TruthGradeResult, TruthMathGrader } from './types';

export interface BoxedExtraction {
    value?: number;
    raw?: string;
    error?: string;
}

/**
 * Extract only the final \boxed{...} marker. Braces are balanced so nested
 * TeX groups do not truncate the expression; the extracted value must still
 * be a plain safe integer.
 */
export function extractLastBoxedInteger(response: string): BoxedExtraction {
    if (typeof response !== 'string') {
        return { error: 'The model response is not text.' };
    }

    // Selecting the last marker before parsing prevents an earlier valid box
    // from hiding a malformed or non-integer final answer.
    const markers = [...response.matchAll(/\\boxed\s*\{/g)];
    const marker = markers[markers.length - 1];
    if (!marker || marker.index === undefined) {
        return { error: 'No final \\boxed{...} integer was found.' };
    }
    if (response.lastIndexOf('\\boxed') > marker.index) {
        return { error: 'The final \\boxed marker has no opening brace.' };
    }

    const openingBrace = marker.index + marker[0].length - 1;
    let depth = 1;
    let closingBrace = -1;
    for (let index = openingBrace + 1; index < response.length; index++) {
        if (response[index] === '{') depth++;
        if (response[index] === '}') {
            depth--;
            if (depth === 0) {
                closingBrace = index;
                break;
            }
        }
    }
    if (closingBrace < 0) {
        return { error: 'The final \\boxed{...} marker has no closing brace.' };
    }

    const raw = response.slice(openingBrace + 1, closingBrace).trim();
    if (!/^[+-]?\d+$/.test(raw)) {
        return { raw, error: `The final boxed value “${raw}” is not an integer.` };
    }
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) {
        return { raw, error: 'The final boxed integer is outside the safe integer range.' };
    }
    return { value, raw };
}

const bareInteger = (response: string): { value: number; raw: string } | { error: string } | undefined => {
    // A boxed marker always owns extraction, even when it is malformed. Only
    // a completely bare integer gets the plain-text compatibility fallback.
    if (/\\boxed/.test(response)) return undefined;
    const raw = response.trim();
    if (!/^[+-]?\d+$/.test(raw)) return undefined;
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) {
        return { error: 'The final integer is outside the safe integer range.' };
    }
    return { value, raw };
};

/** Grade math by exact integer equality, never by approximate numeric text. */
export function gradeMathResponse(
    response: string,
    grader: TruthMathGrader,
    alreadyNormalized = false,
): TruthGradeResult {
    let normalized = response;
    if (!alreadyNormalized) {
        const submitted = parseTruthAnswerResponse(response);
        if (submitted.status === 'malformed') {
            return { status: 'incorrect', detail: submitted.error };
        }
        if (submitted.status === 'valid') normalized = submitted.response;
    }

    const extracted = extractLastBoxedInteger(normalized);
    if (extracted.value === undefined) {
        const bare = typeof normalized === 'string' ? bareInteger(normalized) : undefined;
        if (bare && 'error' in bare) {
            return { status: 'incorrect', detail: bare.error };
        }
        if (bare && 'value' in bare) {
            if (bare.value !== grader.answer) {
                return {
                    status: 'incorrect',
                    detail: `Expected integer ${grader.answer}, but the final answer was ${bare.value}.`,
                };
            }
            return { status: 'correct', detail: `The final integer ${grader.answer} matches.` };
        }
        return { status: 'incorrect', detail: extracted.error ?? 'No integer answer was extracted.' };
    }
    if (extracted.value !== grader.answer) {
        return {
            status: 'incorrect',
            detail: `Expected integer ${grader.answer}, but the final boxed value was ${extracted.value}.`,
        };
    }
    return { status: 'correct', detail: `The final boxed integer ${grader.answer} matches.` };
}
