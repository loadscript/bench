import {
    isRespondLikeToolName,
    markTruthAnswerGrading,
    prepareTruthAnswerResponse,
    truthAnswerGradingMetadata,
    withTruthAnswerProtocol,
    wholeJsonCandidate,
    type TruthWholeJsonCandidate,
} from './answer';
import { extractLastCodeBlock, truthDeepEqual } from './code-runtime';
import { gradeInstructionResponse } from './instruction-grader';
import { gradeMathResponse } from './math-grader';
import { gradeScienceResponse } from './science-grader';
import { createWorkerTruthCodeRuntime } from './worker-runtime';
import type {
    TruthGradeResult,
    TruthGradingContext,
    TruthTask,
    TruthCodeRuntimeInput,
    TruthExactGrader,
} from './types';

const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

// Canonicalize only the two line-separator representations used by the
// known-answer prompts. Other whitespace and line content remain significant.
const canonicalizeMultilineAnswer = (value: string): string =>
    value.replace(/\r\n?/g, '\n').replace(/\\n/g, '\n');

const fallbackContext = (
    task: TruthTask,
    response: string,
    runtime?: TruthCodeRuntimeInput,
): TruthGradingContext => {
    const transcript = [
        { role: 'user' as const, content: withTruthAnswerProtocol(task.prompt) },
        { role: 'assistant' as const, content: response },
    ];
    return {
        task,
        response,
        finalResponse: response,
        transcript,
        toolTrace: [],
        toolCalls: [],
        turns: [],
        runtime,
    };
};

const normalizeCustomResult = (value: unknown): TruthGradeResult => {
    if (typeof value === 'boolean') {
        return value
            ? { status: 'correct', detail: 'The plugin grader accepted the response.' }
            : { status: 'incorrect', detail: 'The plugin grader rejected the response.' };
    }
    if (value !== null && typeof value === 'object') {
        const result = value as { status?: unknown; detail?: unknown; correct?: unknown };
        if ((result.status === 'correct' || result.status === 'incorrect') && typeof result.detail === 'string') {
            return { status: result.status, detail: result.detail };
        }
        if (typeof result.correct === 'boolean') {
            return {
                status: result.correct ? 'correct' : 'incorrect',
                detail: typeof result.detail === 'string' ? result.detail : 'Plugin grader returned a correctness flag.',
            };
        }
    }
    return { status: 'incorrect', detail: 'The plugin grader returned an invalid result.' };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

const exactLabel = (value: unknown): string =>
    typeof value === 'string' ? value : JSON.stringify(value) ?? String(value);

const exactMatches = (actual: unknown, wanted: unknown): boolean =>
    typeof wanted === 'string' && typeof actual === 'string'
        ? actual === wanted
        : truthDeepEqual(actual, wanted);

// Exact non-string answers accept a complete raw JSON value or a complete JSON
// fence. A respond-shaped object additionally accepts the protocol's tool and
// unlabeled fences so an exact envelope is matched before it is unwrapped.
const exactCandidates = (
    response: string,
    expected: unknown,
): TruthWholeJsonCandidate[] => {
    const candidates: TruthWholeJsonCandidate[] = [];
    const jsonCandidate = wholeJsonCandidate(response, 'json');
    if (jsonCandidate) candidates.push(jsonCandidate);
    if (expected === null || typeof expected !== 'object') return candidates;

    const respondCandidate = wholeJsonCandidate(response, 'respond');
    if (!respondCandidate || respondCandidate.text === jsonCandidate?.text) return candidates;
    try {
        const parsed: unknown = JSON.parse(respondCandidate.text);
        if (isRecord(parsed) && isRespondLikeToolName(parsed.tool)) candidates.push(respondCandidate);
    } catch {
        // A malformed respond envelope is handled by the protocol parser; an
        // exact object can still match a valid raw/fenced object above.
    }
    return candidates;
};

// Compare equivalent respond envelopes after decoding the supported
// JSON-encoded arguments representation, while retaining the raw response for
// mismatch details and artifact output.
const exactJsonValues = (text: string): unknown[] => {
    const parsed: unknown = JSON.parse(text);
    const values = [parsed];
    if (isRecord(parsed) && isRespondLikeToolName(parsed.tool) && typeof parsed.arguments === 'string') {
        try {
            // Keep the raw shape as a candidate too: an exact answer may
            // intentionally use a JSON-encoded arguments string.
            values.push({ ...parsed, arguments: JSON.parse(parsed.arguments) });
        } catch {
            // The raw shape remains available for exact matching.
        }
    }
    return values;
};

/** Grade one exact response, including whole JSON values and JSON fences. */
const gradeExactResponse = (response: string, grader: TruthExactGrader): TruthGradeResult => {
    const expected = grader.answer;
    const normalize = (value: unknown): unknown => {
        if (typeof value !== 'string') return value;
        let result = grader.normalize === 'none' ? value : value.trim();
        if (grader.normalize === 'lowercase' || grader.caseSensitive === false) result = result.toLowerCase();
        return result;
    };
    const actualText = grader.normalize === 'none' ? response : response.trim();
    const multilineAnswer = grader.normalizeMultiline === true
        && typeof expected === 'string'
        && (expected.includes('\n') || expected.includes('\\n'));
    const actualInput = multilineAnswer ? canonicalizeMultilineAnswer(actualText) : actualText;
    const wanted = normalize(multilineAnswer ? canonicalizeMultilineAnswer(expected) : expected);

    if (typeof expected === 'string') {
        const actual = normalize(actualInput);
        if (exactMatches(actual, wanted)) {
            return { status: 'correct', detail: `Exact answer “${exactLabel(expected)}” matches.` };
        }
        return { status: 'incorrect', detail: `Expected exact answer “${exactLabel(expected)}”, received “${actualText}”.` };
    }

    // Try every permitted whole JSON representation before retaining text for
    // a useful mismatch. This preserves exact object answers even when their
    // shape is also a valid respond envelope.
    let actualForDetail: unknown = normalize(actualInput);
    let parsed = false;
    for (const candidate of exactCandidates(response, expected)) {
        try {
            for (const value of exactJsonValues(candidate.text)) {
                const actual = normalize(value);
                if (!parsed) actualForDetail = actual;
                parsed = true;
                if (exactMatches(actual, wanted)) {
                    return { status: 'correct', detail: `Exact answer “${exactLabel(expected)}” matches.` };
                }
            }
        } catch {
            // Keep the original text as the mismatch value.
        }
    }
    if (!parsed) actualForDetail = normalize(actualInput);
    if (exactMatches(actualForDetail, wanted)) {
        return { status: 'correct', detail: `Exact answer “${exactLabel(expected)}” matches.` };
    }
    return { status: 'incorrect', detail: `Expected exact answer “${exactLabel(expected)}”, received “${actualText}”.` };
};

/** Whether an exact object answer must win over respond-envelope unwrapping. */
export function isTruthExactObjectResponse(task: TruthTask, response: string): boolean {
    const grader = task.grader;
    if (typeof grader === 'function' || grader.type !== 'exact') return false;
    if (grader.answer === null || typeof grader.answer !== 'object') return false;
    return gradeExactResponse(response, grader).status === 'correct';
}

/**
 * Grade one final response using specialized graders or a plugin-owned custom
 * grader. Coding execution remains injectable; the default is a Worker.
 */
export async function gradeTruthTask(
    task: TruthTask,
    response: string,
    runtime?: TruthCodeRuntimeInput,
    context?: TruthGradingContext,
): Promise<TruthGradeResult> {
    const originalContext = context ?? fallbackContext(task, response, runtime);
    const metadata = truthAnswerGradingMetadata(originalContext, response, task);
    const transcriptResponse = [...originalContext.transcript].reverse()
        .find((message) => message.role === 'assistant')?.content;
    // A shallow or deep context wrapper can retain a normalized response while
    // its transcript still holds the raw envelope. Infer that raw response only
    // when both public grading fields agree with the callback argument.
    const inferredRawResponse = !metadata
        && originalContext.response === response
        && originalContext.finalResponse === response
        && transcriptResponse !== undefined
        && transcriptResponse !== response
        ? transcriptResponse
        : response;
    const rawResponse = metadata?.rawResponse ?? inferredRawResponse;
    const exactObjectMatch = metadata?.exactObjectMatch
        ?? isTruthExactObjectResponse(task, rawResponse);
    const preparation = metadata ?? prepareTruthAnswerResponse(rawResponse, exactObjectMatch);
    // Only the grading view is normalized. The transcript and all artifact
    // arrays continue to contain the provider's raw response. Prefer mutating
    // the two grading fields to preserve context identity, but support frozen
    // plugin contexts by using a normalized shallow copy when necessary.
    let gradingContext = originalContext;
    try {
        if (originalContext.response !== preparation.response) {
            originalContext.response = preparation.response;
        }
        if (originalContext.finalResponse !== preparation.response) {
            originalContext.finalResponse = preparation.response;
        }
        markTruthAnswerGrading(originalContext, preparation);
    } catch {
        gradingContext = {
            ...originalContext,
            response: preparation.response,
            finalResponse: preparation.response,
        };
        markTruthAnswerGrading(gradingContext, preparation);
    }

    const grader = task.grader;
    // Exact whole-object answers take precedence over the respond protocol,
    // including an object whose shape is exactly the canonical envelope.
    if (typeof grader !== 'function' && grader.type === 'exact'
        && grader.answer !== null && typeof grader.answer === 'object') {
        const rawExact = gradeExactResponse(rawResponse, grader);
        if (rawExact.status === 'correct') return rawExact;
    }

    // A malformed explicit respond submission is never silently graded as its
    // raw envelope, including by a plugin-owned custom grader.
    if (preparation.error) {
        return { status: 'incorrect', detail: preparation.error };
    }

    if (typeof grader === 'function') {
        try {
            return normalizeCustomResult(await grader(gradingContext));
        } catch (error) {
            return { status: 'incorrect', detail: `Custom grader error: ${errorMessage(error)}` };
        }
    }

    // Grader type owns correctness. Categories are display/plugin metadata,
    // so injected adapters may reuse a deterministic grader in another category.
    switch (grader.type) {
        case 'math':
            return gradeMathResponse(preparation.response, grader, true);
        case 'science':
            return gradeScienceResponse(preparation.response, grader, true);
        case 'instruction':
            return gradeInstructionResponse(preparation.response, grader.constraints);
        case 'exact':
            return gradeExactResponse(preparation.response, grader);
        case 'custom': {
            const grade = grader.grade ?? grader.evaluate;
            if (typeof grade !== 'function') {
                return { status: 'incorrect', detail: 'The custom grader has no grade function.' };
            }
            try {
                return normalizeCustomResult(await grade(gradingContext));
            } catch (error) {
                return { status: 'incorrect', detail: `Custom grader error: ${errorMessage(error)}` };
            }
        }
        case 'coding': {
            const language = grader.language ?? task.language ?? 'javascript';
            if (language !== 'javascript' && language !== 'typescript') {
                return {
                    status: 'incorrect',
                    detail: `${language} has no native benchmark runtime; use a plugin-owned custom grader instead of claiming execution.`,
                };
            }
            const responseText = preparation.response;
            let source = extractLastCodeBlock(responseText, language);
            if (source === undefined && !responseText.includes('```')) {
                // With no fences at all, the entire response is the submitted
                // source. Wrong-language, multiple, and unclosed fences still
                // follow the existing extraction rejection path.
                source = responseText;
            }
            if (source === undefined) {
                return {
                    status: 'incorrect',
                    detail: 'No final fenced JavaScript or TypeScript code block was found.',
                };
            }
            try {
                const executor = typeof runtime === 'function'
                    ? { execute: runtime }
                    : runtime ?? createWorkerTruthCodeRuntime();
                const execution = await executor.execute(
                    source,
                    grader.functionName,
                    grader.tests,
                );
                const failures = execution.results.filter((result) => !result.passed);
                const complete = execution.functionFound
                    && execution.results.length === grader.tests.length
                    && failures.length === 0
                    && !execution.error;
                if (!complete) {
                    const details = failures.map((result) =>
                        `${result.name}: ${result.error ?? 'returned a different value'}`,
                    );
                    if (execution.error) details.push(execution.error);
                    if (!execution.functionFound) details.push('The named function was not found.');
                    if (execution.results.length !== grader.tests.length) {
                        details.push(`Only ${execution.results.length} of ${grader.tests.length} tests ran.`);
                    }
                    return {
                        status: 'incorrect',
                        detail: details.length ? details.join('; ') : 'The coding runtime did not complete all tests.',
                    };
                }
                return {
                    status: 'correct',
                    detail: `All ${execution.results.length} grader-only functional test(s) passed for ${grader.functionName}.`,
                };
            } catch (error) {
                return {
                    status: 'incorrect',
                    detail: `Coding runtime error: ${errorMessage(error)}`,
                };
            }
        }
        default:
            return { status: 'incorrect', detail: 'The task has an unknown grader type.' };
    }
}
