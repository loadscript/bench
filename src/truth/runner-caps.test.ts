import { describe, expect, it, vi } from 'vitest';
import type { BenchGeneration, BenchMessage, BenchProvider } from '../core/types';
import { TruthSuiteRunner, parseTextualToolCall, type TruthRunnerCallbacks, type TruthTaskResult } from './runner';
import type { TruthTask } from './types';

const generation = (content: string): BenchGeneration => ({
    content,
    finishReason: 'stop',
    usage: { completionTokens: 1, promptTokens: 2 },
});

const task = (): TruthTask => ({
    id: 'caps-001',
    sectionLabel: 'Caps',
    title: 'Cap contract',
    prompt: 'Call add and finish.',
    difficulty: 'Easy',
    category: 'plugin',
    tools: [{ name: 'add', result: { total: 5 } }],
    maxTurns: 5,
    grader: { type: 'exact', answer: 'done' },
});

const provider = (generateConversation: BenchProvider['generateConversation']): BenchProvider => ({
    model: 'caps/model',
    generate: async () => generation('unused'),
    generateConversation,
});

describe('runner conversation caps and external cancellation', () => {
    it('enforces the run-wide simulated tool cap without grading a limit', async () => {
        const generateConversation = vi.fn(async (_messages: BenchMessage[]) =>
            generation('{"tool":"add","arguments":{"a":2,"b":3}}'),
        );
        const grade = vi.fn(async () => ({ status: 'correct' as const, detail: 'must not grade' }));
        const results: TruthTaskResult[] = [];
        const callbacks: TruthRunnerCallbacks = {
            onTaskComplete: (_modelId, result) => results.push(result),
        };

        await new TruthSuiteRunner().run({
            models: [{ id: 'model', label: 'Model', provider: provider(generateConversation) }],
            tasks: [task()],
            maxTurns: 5,
            maxToolCalls: 1,
            grade,
            clock: () => 0,
            callbacks,
        });

        expect(generateConversation).toHaveBeenCalledTimes(2);
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            taskId: 'caps-001',
            state: 'limit',
            durationMs: 0,
        });
        expect(results[0]?.gradeDetail).toContain('simulated tool-call cap');
        expect(grade).not.toHaveBeenCalled();
    });

    it('links an external AbortSignal and ignores the late conversation result', async () => {
        const controller = new AbortController();
        let resolve!: (value: BenchGeneration) => void;
        const pending = new Promise<BenchGeneration>((res) => { resolve = res; });
        let providerSignal: AbortSignal | undefined;
        const statuses: string[] = [];
        const results: TruthTaskResult[] = [];
        const runner = new TruthSuiteRunner();
        const run = runner.run({
            models: [{
                id: 'model',
                label: 'Model',
                provider: provider(async (messages, _onUpdate, signal) => {
                    providerSignal = signal;
                    return pending;
                }),
            }],
            tasks: [task()],
            signal: controller.signal,
            clock: () => 0,
            callbacks: {
                onStatusChange: (status) => statuses.push(status),
                onTaskComplete: (_modelId, result) => results.push(result),
            },
        });

        controller.abort();
        resolve(generation('done'));
        await run;

        expect(providerSignal?.aborted).toBe(true);
        expect(statuses).toEqual(['running', 'stopped']);
        expect(results).toEqual([]);
    });

    it('recognizes a textual JSON tool call embedded in prose', () => {
        expect(parseTextualToolCall('Call this now: {"tool":"add","arguments":{"a":2,"b":3}} done'))
            .toMatchObject({ status: 'call', call: { name: 'add', arguments: { a: 2, b: 3 } } });
    });
});
