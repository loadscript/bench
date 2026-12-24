import { parseTruthAnswerResponse } from './answer';
import type { TruthAnswerLetter, TruthGradeResult, TruthScienceGrader } from './types';

// Each alternative is anchored at the end of the response. The three forms
// cover a plain marker, a bold whole marker, and a bold answer letter while
// allowing case differences and trailing whitespace. Digits, underscores, and
// other trailing characters therefore cannot turn A1 or A_ into a valid A.
const TERMINAL_SCIENCE_MARKERS: readonly RegExp[] = [
    /(?<![\p{L}\p{N}_*])\*\*\s*answer\s*:\s*(?:\*\*\s*)?([ABCD])\s*\*\*\s*$/iu,
    /(?<![\p{L}\p{N}_*])answer\s*:\s*\*\*\s*([ABCD])\s*\*\*\s*$/iu,
    /(?<![\p{L}\p{N}_*])answer\s*:\s*([ABCD])\s*$/iu,
];

/** Return the answer letter from a terminal marker or one whole A–D letter. */
export function extractScienceAnswer(response: string): TruthAnswerLetter | undefined {
    if (typeof response !== 'string') return undefined;
    for (const pattern of TERMINAL_SCIENCE_MARKERS) {
        const match = pattern.exec(response);
        if (match) return match[1].toUpperCase() as TruthAnswerLetter;
    }
    // Plain-text compatibility is deliberately limited to one letter. Extra
    // prose, multiple letters, digits, and punctuation remain invalid.
    const whole = response.trim();
    return /^[ABCD]$/iu.test(whole) ? whole.toUpperCase() as TruthAnswerLetter : undefined;
}

/** Science grading compares the extracted letter to the local answer key. */
export function gradeScienceResponse(
    response: string,
    grader: TruthScienceGrader,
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
    const answer = extractScienceAnswer(normalized);
    if (!answer) {
        return { status: 'incorrect', detail: 'No final Answer: A|B|C|D marker was found.' };
    }
    if (!grader.choices || grader.choices.length !== 4) {
        return { status: 'incorrect', detail: 'The science grader does not contain four choices.' };
    }
    if (answer !== grader.answer) {
        return {
            status: 'incorrect',
            detail: `Expected Answer: ${grader.answer} (${grader.choices['ABCD'.indexOf(grader.answer)]}), but found Answer: ${answer}.`,
        };
    }
    return {
        status: 'correct',
        detail: `Answer: ${answer} matches the expected choice (${grader.choices['ABCD'.indexOf(answer)]}).`,
    };
}
