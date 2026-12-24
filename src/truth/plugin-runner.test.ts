import { describe, expect, it, vi } from 'vitest';
import type { BenchGeneration, BenchMessage, BenchProvider } from '../core/types';
import {
    TruthSuiteRunner,
    formatToolResultMessage,
    parseTextualToolCall,
    type TruthRunnerCallbacks,
    type TruthTaskResult,
} from './runner';
import type { TruthGradingContext, TruthTask } from './types';
import { TRUTH_TASKS } from './tasks';
import { TRUTH_ANSWER_PROTOCOL_SUFFIX, withTruthAnswerProtocol } from './answer';

const exactTask = (id: string, answer = 'yes'): TruthTask => ({
    id,
    sectionLabel: 'Plugin',
    title: id,
    prompt: `Return ${answer}.`,
    difficulty: 'Easy',
    category: 'plugin',
    grader: { type: 'exact', answer },
});

const provider = (
    generate: BenchProvider['generate'],
    generateConversation?: BenchProvider['generateConversation'],
): BenchProvider => ({ model: 'test/model', generate, ...(generateConversation ? { generateConversation } : {}) });

const generation = (content: string, completionTokens = 1, promptTokens = 2): BenchGeneration => ({
    content,
    finishReason: 'stop',
    usage: { completionTokens, promptTokens, totalTokens: completionTokens + promptTokens },
});

const deferred = <T>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
};

describe('plugin question execution', () => {
    it('grades a one-shot custom evaluator and includes grading in elapsed time', async () => {
        let now = 0;
        let gradingContext: TruthGradingContext | undefined;
        const task: TruthTask = {
            ...exactTask('custom-001'),
            grader: {
                type: 'custom',
                grade: async (context) => {
                    gradingContext = context;
                    now += 7;
                    return { status: 'correct', detail: 'custom evaluator passed' };
                },
            },
        };
        const modelProvider = provider(async () => {
            now += 5;
            return generation('final answer', 3, 4);
        });
        const results: TruthTaskResult[] = [];
        const modelElapsed: number[] = [];
        const callbacks: TruthRunnerCallbacks = {
            onTaskComplete: (_modelId, result) => results.push(result),
            onModelComplete: (_modelId, elapsed) => modelElapsed.push(elapsed),
        };
        await new TruthSuiteRunner().run({
            models: [{ id: 'model', label: 'Model', provider: modelProvider }],
            tasks: [task],
            clock: () => now,
            callbacks,
        });

        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            taskId: 'custom-001',
            state: 'correct',
            response: 'final answer',
            gradeDetail: 'custom evaluator passed',
            completionTokens: 3,
            durationMs: 12,
        });
        expect(modelElapsed).toEqual([12]);
        expect(gradingContext?.transcript).toEqual([
            { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
            { role: 'assistant', content: 'final answer' },
        ]);
    });

    it('replays full history through tool simulation and a scripted user turn', async () => {
        let now = 0;
        const histories: BenchMessage[][] = [];
        let gradingContext: TruthGradingContext | undefined;
        const task: TruthTask = {
            ...exactTask('flow-001'),
            turns: [{ content: 'Follow up' }],
            tools: [{
                name: 'add',
                simulate: (args) => {
                    const value = args as { a: number; b: number };
                    now += 1;
                    return { total: value.a + value.b };
                },
            }],
            maxTurns: 5,
            grader: {
                type: 'custom',
                grade: (context) => {
                    gradingContext = context;
                    now += 4;
                    return context.response === 'done'
                        && context.toolTrace[0]?.result && (context.toolTrace[0].result as { total: number }).total === 5
                        ? { status: 'correct', detail: 'full history graded' }
                        : { status: 'incorrect', detail: 'wrong final response' };
                },
            },
        };
        const generateConversation = vi.fn(async (messages: BenchMessage[]): Promise<BenchGeneration> => {
            histories.push(messages.map((message) => ({ ...message })));
            now += 2;
            if (histories.length === 1) return generation('{"tool":"add","arguments":{"a":2,"b":3}}', 2, 4);
            if (histories.length === 2) return generation('intermediate', 3, 5);
            return generation('done', 5, 6);
        });
        const results: TruthTaskResult[] = [];
        const modelElapsed: number[] = [];
        await new TruthSuiteRunner().run({
            models: [{
                id: 'model',
                label: 'Model',
                provider: provider(async () => generation('unused'), generateConversation),
            }],
            tasks: [task],
            clock: () => now,
            callbacks: {
                onTaskComplete: (_modelId, result) => results.push(result),
                onModelComplete: (_modelId, elapsed) => modelElapsed.push(elapsed),
            },
        });

        const call = '{"tool":"add","arguments":{"a":2,"b":3}}';
        const toolResult = formatToolResultMessage('add', { total: 5 });
        expect(histories).toEqual([
            [{ role: 'user', content: withTruthAnswerProtocol(task.prompt) }],
            [
                { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
                { role: 'assistant', content: call },
                { role: 'user', content: toolResult },
            ],
            [
                { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
                { role: 'assistant', content: call },
                { role: 'user', content: toolResult },
                { role: 'assistant', content: 'intermediate' },
                { role: 'user', content: 'Follow up' },
            ],
        ]);
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            taskId: 'flow-001',
            state: 'correct',
            response: 'done',
            gradeDetail: 'full history graded',
            completionTokens: 10,
            promptTokens: 15,
            totalTokens: 25,
            tokenSource: 'provider',
            durationMs: 11,
            turnDurationsMs: [2, 2, 2],
        });
        expect(results[0]?.transcript).toHaveLength(6);
        expect(results[0]?.toolTrace).toEqual([{
            turn: 1,
            name: 'add',
            tool: 'add',
            arguments: { a: 2, b: 3 },
            args: { a: 2, b: 3 },
            status: 'simulated',
            result: { total: 5 },
        }]);
        expect(gradingContext?.transcript).toHaveLength(6);
        expect(modelElapsed).toEqual([11]);
    });

    it('executes the discovered Tool Usage plugin with its exact simulation', async () => {
        const task = TRUTH_TASKS.find((candidate) => candidate.id === 'tool-usage-simulated-weather-lookup');
        if (!task) throw new Error('Missing discovered tool plugin');
        const histories: BenchMessage[][] = [];
        const generateConversation = vi.fn(async (messages: BenchMessage[]) => {
            histories.push(messages);
            return histories.length === 1
                ? generation('{"tool":"weather","arguments":{"city":"Paris"}}', 2, 3)
                : generation('Paris: 21 °C.', 4, 5);
        });
        const results: TruthTaskResult[] = [];
        await new TruthSuiteRunner().run({
            models: [{
                id: 'model', label: 'Model',
                provider: provider(async () => generation('unused'), generateConversation),
            }],
            tasks: [task],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
        });
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            taskId: 'tool-usage-simulated-weather-lookup',
            state: 'correct',
            response: 'Paris: 21 °C.',
            completionTokens: 6,
            promptTokens: 8,
        });
        expect(histories[1]?.[2]).toEqual({
            role: 'user',
            content: '{"tool":"weather","result":{"city":"Paris","temperatureC":21}}',
        });
    });

    it('handles malformed and unknown calls as incorrect results', async () => {
        for (const [id, content, detail] of [
            ['malformed-001', '```json\n{"tool":"add",\n```', 'malformed'],
            ['unknown-001', '{"tool":"missing","arguments":{}}', 'Unknown tool'],
        ] as const) {
            const results: TruthTaskResult[] = [];
            const task = { ...exactTask(id), tools: [{ name: 'add', result: { total: 5 } }] };
            await new TruthSuiteRunner().run({
                models: [{
                    id: 'model',
                    label: 'Model',
                    provider: provider(
                        async () => generation('unused'),
                        async () => generation(content),
                    ),
                }],
                tasks: [task],
                clock: () => 0,
                callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
            });
            expect(results).toHaveLength(1);
            expect(results[0]?.state).toBe('incorrect');
            expect(results[0]?.gradeDetail).toContain(detail);
        }
    });

    it('enforces the model-call cap and reports unsupported conversation providers', async () => {
        const capTask: TruthTask = {
            ...exactTask('cap-001'),
            tools: [{ name: 'add', result: { total: 5 } }],
            maxTurns: 2,
        };
        const generateConversation = vi.fn(async () => generation('{"tool":"add","arguments":{}}'));
        const capResults: TruthTaskResult[] = [];
        await new TruthSuiteRunner().run({
            models: [{
                id: 'model', label: 'Model',
                provider: provider(async () => generation('unused'), generateConversation),
            }],
            tasks: [capTask],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => capResults.push(result) },
        });
        expect(generateConversation).toHaveBeenCalledTimes(2);
        expect(capResults[0]?.state).toBe('limit');
        expect(capResults[0]?.gradeDetail).toContain('2-call turn cap');

        const unsupportedResults: TruthTaskResult[] = [];
        await new TruthSuiteRunner().run({
            models: [{ id: 'model', label: 'Model', provider: provider(async () => generation('unused')) }],
            tasks: [capTask],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => unsupportedResults.push(result) },
        });
        expect(unsupportedResults[0]?.state).toBe('error');
        expect(unsupportedResults[0]?.error).toContain('does not support generateConversation');
    });

    it('stops between turns and ignores a late conversation promise', async () => {
        const pending = deferred<BenchGeneration>();
        const statuses: string[] = [];
        const results: TruthTaskResult[] = [];
        const modelStarts: string[] = [];
        const modelCompletes: number[] = [];
        const runner = new TruthSuiteRunner();
        const task: TruthTask = {
            ...exactTask('cancel-001'),
            tools: [{ name: 'add', result: { total: 5 } }],
        };
        const run = runner.run({
            models: [{
                id: 'model', label: 'Model',
                provider: provider(
                    async () => generation('unused'),
                    () => pending.promise,
                ),
            }],
            tasks: [task],
            clock: () => 0,
            callbacks: {
                onStatusChange: (status) => statuses.push(status),
                onTaskComplete: (_modelId, result) => results.push(result),
                onModelStart: (modelId) => modelStarts.push(modelId),
                onModelComplete: (_modelId, elapsed) => modelCompletes.push(elapsed),
            },
        });
        runner.stop();
        pending.resolve(generation('{"tool":"add","arguments":{}}'));
        await run;
        expect(statuses).toEqual(['running', 'stopped']);
        expect(results).toEqual([]);
        expect(modelStarts).toEqual(['model']);
        expect(modelCompletes).toEqual([0]);
    });

    it('reports independent model wall time rather than a summed duration', async () => {
        const alpha = deferred<BenchGeneration>();
        const beta = deferred<BenchGeneration>();
        const alphaDone = deferred<void>();
        let now = 0;
        const starts: string[] = [];
        const completions: Array<[string, number]> = [];
        const runner = new TruthSuiteRunner();
        const run = runner.run({
            models: [
                { id: 'alpha', label: 'Alpha', provider: provider(() => alpha.promise) },
                { id: 'beta', label: 'Beta', provider: provider(() => beta.promise) },
            ],
            tasks: [exactTask('wall-001')],
            clock: () => now,
            callbacks: {
                onModelStart: (modelId) => starts.push(modelId),
                onModelComplete: (modelId, elapsedMs) => {
                    completions.push([modelId, elapsedMs]);
                    if (modelId === 'alpha') alphaDone.resolve(undefined);
                },
            },
        });
        expect(starts).toEqual(['alpha', 'beta']);
        now = 5;
        alpha.resolve(generation('yes'));
        await alphaDone.promise;
        now = 9;
        beta.resolve(generation('yes'));
        await run;
        expect(completions).toEqual([['alpha', 5], ['beta', 9]]);
    });

    it('executes injected suites with arbitrary category sizes and authored order', async () => {
        const tasks = [
            exactTask('zeta-1', 'z1'),
            exactTask('alpha-1', 'a1'),
            exactTask('alpha-2', 'a2'),
            exactTask('alpha-3', 'a3'),
        ];
        const results: TruthTaskResult[] = [];
        const modelProvider = provider(async (prompt) => {
            const originalPrompt = prompt.split(TRUTH_ANSWER_PROTOCOL_SUFFIX)[0] ?? prompt;
            return generation(originalPrompt.replace('Return ', '').replace('.', ''));
        });
        await new TruthSuiteRunner().run({
            models: [{ id: 'model', label: 'Model', provider: modelProvider }],
            tasks,
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
        });
        expect(results.map((result) => [result.taskId, result.state, result.response])).toEqual([
            ['zeta-1', 'correct', 'z1'],
            ['alpha-1', 'correct', 'a1'],
            ['alpha-2', 'correct', 'a2'],
            ['alpha-3', 'correct', 'a3'],
        ]);
    });

    it('parses raw and fenced tool calls without treating ordinary JSON as a call', () => {
        expect(parseTextualToolCall('{"tool":"add","arguments":{"a":1}}')).toEqual({
            status: 'call',
            call: {
                name: 'add',
                arguments: { a: 1 },
                raw: { tool: 'add', arguments: { a: 1 } },
            },
        });
        expect(parseTextualToolCall('```json\n{"tool":"add"}\n```').status).toBe('call');
        expect(parseTextualToolCall('{"answer":42}').status).toBe('none');
        expect(parseTextualToolCall('{"tool":"add",').status).toBe('malformed');
    });
});
