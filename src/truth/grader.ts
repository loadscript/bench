import { extractLastCodeBlock } from './code-runtime';
import { gradeInstructionResponse } from './instruction-grader';
import { gradeMathResponse } from './math-grader';
import { gradeScienceResponse } from './science-grader';
import { createWorkerTruthCodeRuntime } from './worker-runtime';
import type { TruthGradeResult, TruthTask, TruthCodeRuntimeInput } from './types';

/**
 * Grade one model response using the task's discriminated grader metadata.
 * Coding execution is injectable; the default is a fresh terminating Worker.
 */
export async function gradeTruthTask(
    task: TruthTask,
    response: string,
    runtime?: TruthCodeRuntimeInput,
): Promise<TruthGradeResult> {
    if (task.category !== task.grader.type) {
        return { status: 'incorrect', detail: 'Task category and grader type do not match.' };
    }
    switch (task.grader.type) {
        case 'math':
            return gradeMathResponse(response, task.grader);
        case 'science':
            return gradeScienceResponse(response, task.grader);
        case 'instruction':
            return gradeInstructionResponse(response, task.grader.constraints);
        case 'coding': {
            const source = extractLastCodeBlock(response);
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
                    task.grader.functionName,
                    task.grader.tests,
                );
                const failures = execution.results.filter((result) => !result.passed);
                const complete = execution.functionFound
                    && execution.results.length === task.grader.tests.length
                    && failures.length === 0
                    && !execution.error;
                if (!complete) {
                    const details = failures.map((result) =>
                        `${result.name}: ${result.error ?? 'returned a different value'}`,
                    );
                    if (execution.error) details.push(execution.error);
                    if (!execution.functionFound) details.push('The named function was not found.');
                    if (execution.results.length !== task.grader.tests.length) {
                        details.push(`Only ${execution.results.length} of ${task.grader.tests.length} tests ran.`);
                    }
                    return {
                        status: 'incorrect',
                        detail: details.length ? details.join('; ') : 'The coding runtime did not complete all tests.',
                    };
                }
                return {
                    status: 'correct',
                    detail: `All ${execution.results.length} grader-only functional test(s) passed for ${task.grader.functionName}.`,
                };
            } catch (error) {
                return {
                    status: 'incorrect',
                    detail: `Coding runtime error: ${error instanceof Error ? error.message : String(error)}`,
                };
            }
        }
        default:
            return { status: 'incorrect', detail: 'The task has an unknown grader type.' };
    }
}
