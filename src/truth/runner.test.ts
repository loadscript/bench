// truth/runner.test.ts — deterministic execution, grading, and cancellation contracts.
import { describe, expect, it, vi } from 'vitest';
import type { BenchGeneration, BenchGenerationOptions, BenchProvider } from '../core/types';
import {
    TruthSuiteRunner,
    type TruthRunnerCallbacks,
    type TruthTaskResult
} from './runner';
import type { TruthCodingTask, TruthMathTask } from './types';
import { createLocalTruthCodeRuntime } from './code-runtime';
import { withTruthAnswerProtocol } from './answer';

const mathTask = (id: string | number): TruthMathTask => ({
    id: String(id),
    sectionLabel: 'Math · AIME-style',
    title: `Math task ${id}`,
    prompt: `Return four for task ${id}.`,
    difficulty: 'Easy',
    category: 'math',
    grader: { type: 'math', answer: 4 }
});

const oneShotArtifacts = (
    prompt: string,
    response: string,
    promptTokens: number,
    totalTokens: number,
) => {
    const prompted = withTruthAnswerProtocol(prompt);
    const estimatedPromptTokens = Math.ceil(prompted.length / 4);
    // The final two arguments retain the independently known completion-token
    // delta while prompt usage is estimated from the actual prompted message.
    const completionTokens = totalTokens - promptTokens;
    return {
        promptTokens: estimatedPromptTokens,
        totalTokens: estimatedPromptTokens + completionTokens,
        transcript: [
            { role: 'user', content: prompted },
            { role: 'assistant', content: response },
        ],
        turns: [],
        turnDurationsMs: [],
        toolTrace: [],
        toolCalls: [],
    };
};

const providerWithGenerate = (
    generate: BenchProvider['generate']
): BenchProvider => ({ model: 'test/model', generate });

const deferred = <T>() => {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
};

describe('TruthSuiteRunner', () => {
    it('runs one Quick attempt per task with default seeds and grades real responses', async () => {
        const tasks = [mathTask(1), mathTask(2)];
        const generate = vi.fn(async (
            _prompt: string,
            onUpdate?: (chunk: string) => void,
            _signal?: AbortSignal,
            _options?: BenchGenerationOptions
        ): Promise<BenchGeneration> => {
            onUpdate?.('\\boxed{4}');
            return {
                content: '\\boxed{4}',
                reasoning: '12345678',
                finishReason: 'stop'
            };
        });
        const results: TruthTaskResult[] = [];
        const statuses: string[] = [];
        const callbacks: TruthRunnerCallbacks = {
            onTaskComplete: (_modelId, result) => results.push(result),
            onStatusChange: (status) => statuses.push(status)
        };
        const runner = new TruthSuiteRunner();

        await runner.run({
            models: [{ id: 'alpha', label: 'Alpha', provider: providerWithGenerate(generate) }],
            tasks,
            callbacks,
            clock: () => 0
        });

        // \\boxed{4} is 9 chars and the reasoning is 8 chars: ceil(17/4) = 5.
        expect(results).toEqual([
            {
                modelId: 'alpha',
                taskId: '1',
                state: 'correct',
                response: '\\boxed{4}',
                reasoning: '12345678',
                gradeDetail: 'The final boxed integer 4 matches.',
                completionTokens: 5,
                ...oneShotArtifacts('Return four for task 1.', '\\boxed{4}', 6, 11),
                tokenSource: 'estimate',
                durationMs: 0,
                finishReason: 'stop'
            },
            {
                modelId: 'alpha',
                taskId: '2',
                state: 'correct',
                response: '\\boxed{4}',
                reasoning: '12345678',
                gradeDetail: 'The final boxed integer 4 matches.',
                completionTokens: 5,
                ...oneShotArtifacts('Return four for task 2.', '\\boxed{4}', 6, 11),
                tokenSource: 'estimate',
                durationMs: 0,
                finishReason: 'stop'
            }
        ]);
        expect(statuses).toEqual(['running', 'complete']);
        expect(generate).toHaveBeenCalledTimes(2);
        expect(generate.mock.calls[0][3]).toEqual({
            temperature: 1,
            topP: 0.95,
            maxTokens: 32768,
            seed: 1000,
            n: 1
        });
        expect(generate.mock.calls[1][3]).toEqual({
            temperature: 1,
            topP: 0.95,
            maxTokens: 32768,
            seed: 1001,
            n: 1
        });
    });

    it('executes coding responses through the real local JavaScript test runtime', async () => {
        const codingTask: TruthCodingTask = {
            id: 'javascript-051',
            sectionLabel: 'Coding · Algorithms',
            title: 'Double a number',
            prompt: 'Return a JavaScript function named double.',
            difficulty: 'Easy',
            category: 'javascript',
            grader: {
                type: 'coding',
                functionName: 'double',
                tests: [{ name: 'doubles three', args: [3], expected: 6 }]
            }
        };
        const results: TruthTaskResult[] = [];
        const provider = providerWithGenerate(async () => ({
            content: '```js\nfunction double(value) { return value * 2; }\n```',
            finishReason: 'stop',
            usage: { completionTokens: 4 }
        }));
        const runner = new TruthSuiteRunner();

        await runner.run({
            models: [{ id: 'coder', label: 'Coder', provider }],
            tasks: [codingTask],
            runtime: createLocalTruthCodeRuntime(),
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) }
        });

        expect(results).toEqual([
            {
                modelId: 'coder',
                taskId: 'javascript-051',
                state: 'correct',
                response: '```js\nfunction double(value) { return value * 2; }\n```',
                gradeDetail: 'All 1 grader-only functional test(s) passed for double.',
                completionTokens: 4,
                ...oneShotArtifacts(
                    codingTask.prompt,
                    '```js\nfunction double(value) { return value * 2; }\n```',
                    11,
                    15,
                ),
                tokenSource: 'provider',
                durationMs: 0,
                finishReason: 'stop'
            }
        ]);
    });

    it('maps length to limit, prefers provider usage, and never grades a limit', async () => {
        const grade = vi.fn(async () => ({ status: 'correct' as const, detail: 'must not run' }));
        const results: TruthTaskResult[] = [];
        const provider = providerWithGenerate(async () => ({
            content: '\\boxed{4}',
            finishReason: 'length',
            usage: { completionTokens: 12 }
        }));
        const runner = new TruthSuiteRunner();

        await runner.run({
            models: [{ id: 'alpha', label: 'Alpha', provider }],
            tasks: [mathTask(1)],
            grade,
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) }
        });

        expect(results).toEqual([
            {
                modelId: 'alpha',
                taskId: '1',
                state: 'limit',
                response: '\\boxed{4}',
                gradeDetail: 'Generation reached the token limit; the response was not graded.',
                completionTokens: 12,
                ...oneShotArtifacts('Return four for task 1.', '\\boxed{4}', 6, 18),
                tokenSource: 'provider',
                durationMs: 0,
                finishReason: 'length'
            }
        ]);
        expect(grade).not.toHaveBeenCalled();
    });

    it('keeps provider errors separate and continues the model queue', async () => {
        const results: TruthTaskResult[] = [];
        const generate = vi
            .fn<BenchProvider['generate']>()
            .mockRejectedValueOnce(new Error('provider offline'))
            .mockResolvedValueOnce({
                content: '\\boxed{4}',
                finishReason: 'stop',
                usage: { completionTokens: 2 }
            });
        const runner = new TruthSuiteRunner();

        await runner.run({
            models: [{ id: 'alpha', label: 'Alpha', provider: providerWithGenerate(generate) }],
            tasks: [mathTask(1), mathTask(2)],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) }
        });

        expect(results[0]).toEqual({
            modelId: 'alpha',
            taskId: '1',
            state: 'error',
            response: '',
            durationMs: 0,
            error: 'provider offline'
        });
        expect(results[1]).toEqual({
            modelId: 'alpha',
            taskId: '2',
            state: 'correct',
            response: '\\boxed{4}',
            gradeDetail: 'The final boxed integer 4 matches.',
            completionTokens: 2,
            ...oneShotArtifacts('Return four for task 2.', '\\boxed{4}', 6, 8),
            tokenSource: 'provider',
            durationMs: 0,
            finishReason: 'stop'
        });
    });

    it('starts selected model queues concurrently', async () => {
        const alpha = deferred<BenchGeneration>();
        const beta = deferred<BenchGeneration>();
        const alphaGenerate = vi.fn(() => alpha.promise);
        const betaGenerate = vi.fn(() => beta.promise);
        const results: TruthTaskResult[] = [];
        const runner = new TruthSuiteRunner();
        const run = runner.run({
            models: [
                { id: 'alpha', label: 'Alpha', provider: providerWithGenerate(alphaGenerate) },
                { id: 'beta', label: 'Beta', provider: providerWithGenerate(betaGenerate) }
            ],
            tasks: [mathTask(1)],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) }
        });

        expect(alphaGenerate).toHaveBeenCalledTimes(1);
        expect(betaGenerate).toHaveBeenCalledTimes(1);
        alpha.resolve({ content: '\\boxed{4}', finishReason: 'stop', usage: { completionTokens: 1 } });
        beta.resolve({ content: '\\boxed{4}', finishReason: 'stop', usage: { completionTokens: 1 } });
        await run;
        expect(results.map((result) => result.modelId).sort()).toEqual(['alpha', 'beta']);
        expect(results.map((result) => result.state).sort()).toEqual(['correct', 'correct']);
    });

    it('prevents overlap and ignores a late promise from a stopped run', async () => {
        const oldGeneration = deferred<BenchGeneration>();
        const oldStatuses: string[] = [];
        const oldResults: TruthTaskResult[] = [];
        const runner = new TruthSuiteRunner();
        let oldSignal: AbortSignal | undefined;
        const oldProvider = providerWithGenerate((_prompt, _onUpdate, signal) => {
            oldSignal = signal;
            return oldGeneration.promise;
        });
        const oldRun = runner.run({
            models: [{ id: 'old', label: 'Old', provider: oldProvider }],
            tasks: [mathTask(1)],
            clock: () => 0,
            callbacks: {
                onStatusChange: (status) => oldStatuses.push(status),
                onTaskComplete: (_modelId, result) => oldResults.push(result)
            }
        });

        await expect(
            runner.run({
                models: [{ id: 'other', label: 'Other', provider: oldProvider }],
                tasks: [mathTask(1)]
            })
        ).rejects.toThrow('A Truth suite run is already in progress.');

        runner.stop();
        expect(oldSignal?.aborted).toBe(true);
        expect(oldStatuses).toEqual(['running', 'stopped']);

        const newResults: TruthTaskResult[] = [];
        const newStatuses: string[] = [];
        const newProvider = providerWithGenerate(async () => ({
            content: '\\boxed{4}',
            finishReason: 'stop',
            usage: { completionTokens: 1 }
        }));
        await runner.run({
            models: [{ id: 'new', label: 'New', provider: newProvider }],
            tasks: [mathTask(1)],
            clock: () => 0,
            callbacks: {
                onStatusChange: (status) => newStatuses.push(status),
                onTaskComplete: (_modelId, result) => newResults.push(result)
            }
        });

        oldGeneration.resolve({ content: '\\boxed{4}', finishReason: 'stop' });
        await oldRun;

        expect(oldStatuses).toEqual(['running', 'stopped']);
        expect(oldResults).toEqual([]);
        expect(newStatuses).toEqual(['running', 'complete']);
        expect(newResults).toHaveLength(1);
        expect(newResults[0].state).toBe('correct');
    });
});
