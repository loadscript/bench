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
        { role: 'user' as const, content: task.prompt },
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
    const gradingContext = context ?? fallbackContext(task, response, runtime);
    const grader = task.grader;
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
            return gradeMathResponse(response, grader);
        case 'science':
            return gradeScienceResponse(response, grader);
        case 'instruction':
            return gradeInstructionResponse(response, grader.constraints);
        case 'exact': {
            const expected = grader.answer;
            const normalize = (value: unknown): unknown => {
                if (typeof value !== 'string') return value;
                let result = grader.normalize === 'none' ? value : value.trim();
                if (grader.normalize === 'lowercase' || grader.caseSensitive === false) result = result.toLowerCase();
                return result;
            };
            const actualText = grader.normalize === 'none' ? response : response.trim();
            // Multiline canonicalization is opt-in and only applies when the
            // expected answer itself contains a line separator. This preserves
            // strict exact grading for every unrelated exact grader.
            const multilineAnswer = grader.normalizeMultiline === true
                && typeof expected === 'string'
                && (expected.includes('\n') || expected.includes('\\n'));
            const actualInput = multilineAnswer ? canonicalizeMultilineAnswer(actualText) : actualText;
            let actual: unknown = normalize(actualInput);
            // Exact graders also accept JSON numbers, booleans, arrays, and
            // objects without coercing a numeric answer to display text.
            if (typeof expected !== 'string') {
                try { actual = normalize(JSON.parse(actualText)); } catch { /* retain text for a useful mismatch */ }
            }
            const wanted = normalize(multilineAnswer ? canonicalizeMultilineAnswer(expected) : expected);
            const matches = typeof wanted === 'string' && typeof actual === 'string'
                ? actual === wanted
                : truthDeepEqual(actual, wanted);
            const label = (value: unknown): string => typeof value === 'string' ? value : JSON.stringify(value) ?? String(value);
            if (matches) return { status: 'correct', detail: `Exact answer “${label(expected)}” matches.` };
            return { status: 'incorrect', detail: `Expected exact answer “${label(expected)}”, received “${actualText}”.` };
        }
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
            const source = extractLastCodeBlock(response, language);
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
