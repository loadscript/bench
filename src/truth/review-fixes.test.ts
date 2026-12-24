import { describe, expect, it, vi } from 'vitest';
import type { BenchGeneration, BenchMessage, BenchProvider } from '../core/types';
import {
    parseTruthAnswerResponse,
    truthAnswerText,
} from './answer';
import { createLocalTruthCodeRuntime } from './code-runtime';
import { gradeTruthTask } from './grader';
import {
    TruthSuiteRunner,
    type TruthRunnerRunOptions,
    type TruthTaskResult,
} from './runner';
import type { TruthGradingContext, TruthTask } from './types';

const envelope = (answer: unknown): string => JSON.stringify({
    tool: 'respond',
    arguments: { answer },
});

const makeTask = (grader: TruthTask['grader'], extra: Partial<TruthTask> = {}): TruthTask => ({
    id: 'review-fix',
    sectionLabel: 'Review fixes',
    title: 'Review fix regression',
    prompt: 'Return the requested answer.',
    difficulty: 'Easy',
    category: 'plugin',
    grader,
    ...extra,
});

const generation = (content: string): BenchGeneration => ({
    content,
    finishReason: 'stop',
    usage: { completionTokens: 1, promptTokens: 2, totalTokens: 3 },
});

const provider = (
    responses: readonly string[],
    conversation: boolean,
    histories: BenchMessage[][],
): BenchProvider => ({
    model: 'review/fix',
    generate: async () => generation(responses[0] ?? ''),
    ...(conversation ? {
        generateConversation: async (messages: BenchMessage[]) => {
            histories.push(messages.map((message) => ({ ...message })));
            return generation(responses[Math.min(histories.length - 1, responses.length - 1)] ?? '');
        },
    } : {}),
});

const runOneShot = async (
    task: TruthTask,
    response: string,
    grade?: TruthRunnerRunOptions['grade'],
) => {
    const results: TruthTaskResult[] = [];
    await new TruthSuiteRunner().run({
        models: [{
            id: 'model', label: 'Model', provider: provider([response], false, []),
        }],
        tasks: [task],
        clock: () => 0,
        ...(grade ? { grade } : {}),
        callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
    });
    return results[0];
};

const runConversation = async (
    task: TruthTask,
    responses: readonly string[],
    grade?: TruthRunnerRunOptions['grade'],
) => {
    const results: TruthTaskResult[] = [];
    const histories: BenchMessage[][] = [];
    await new TruthSuiteRunner().run({
        models: [{
            id: 'model', label: 'Model', provider: provider(responses, true, histories),
        }],
        tasks: [task],
        clock: () => 0,
        ...(grade ? { grade } : {}),
        callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
    });
    return { result: results[0], histories };
};

describe('T9 review corrections', () => {
    it('normalizes exactly once when optional grading context is omitted', async () => {
        const nested = envelope(envelope(42));
        const task = makeTask({ type: 'math', answer: 42 });
        expect((await gradeTruthTask(task, nested)).status).toBe('incorrect');

        let callbackResponse = '';
        const withoutContext = await runOneShot(task, nested, async (taskValue, response, runtime) => {
            callbackResponse = response;
            return gradeTruthTask(taskValue, response, runtime);
        });
        expect(callbackResponse).toBe(nested);
        expect(withoutContext?.state).toBe('incorrect');
        expect(withoutContext?.response).toBe(nested);
        expect(withoutContext?.transcript?.at(-1)).toEqual({ role: 'assistant', content: nested });

        const withContext = await runOneShot(task, nested, async (taskValue, response, runtime, context) =>
            gradeTruthTask(taskValue, response, runtime, context));
        expect(withContext?.state).toBe('incorrect');

        const conversation = await runConversation(
            { ...task, multiTurn: true },
            [nested],
            async (taskValue, response, runtime) => gradeTruthTask(taskValue, response, runtime),
        );
        expect(conversation.result?.state).toBe('incorrect');
        expect(conversation.result?.response).toBe(nested);
        expect(conversation.result?.turns?.[0]?.response).toBe(nested);
        expect(conversation.result?.transcript?.at(-1)).toEqual({ role: 'assistant', content: nested });
    });

    it('rejects leading-extra unquoted malformed respond objects in every grading path', async () => {
        const malformed = '{extra:true, tool:"respond", arguments:{answer:42}}';
        expect(parseTruthAnswerResponse(malformed).status).toBe('malformed');
        const customGrade = vi.fn(() => true);
        const task = makeTask({ type: 'custom', grade: customGrade });
        expect((await gradeTruthTask(task, malformed)).status).toBe('incorrect');
        expect(customGrade).not.toHaveBeenCalled();

        const override = vi.fn(async () => ({ status: 'correct' as const, detail: 'must not rescue' }));
        const oneShot = await runOneShot(task, malformed, override);
        expect(oneShot?.state).toBe('incorrect');
        expect(oneShot?.response).toBe(malformed);
        expect(override).not.toHaveBeenCalled();

        const conversation = await runConversation({ ...task, multiTurn: true }, [malformed], override);
        expect(conversation.result?.state).toBe('incorrect');
        expect(conversation.result?.response).toBe(malformed);
        expect(override).not.toHaveBeenCalled();
    });

    it('does not confuse unfenced JavaScript source with a respond envelope', async () => {
        const source = 'const call = { tool: "respond", arguments: { answer: 42 } };\n'
            + 'function add(a, b) { return a + b; }';
        const task = makeTask({
            type: 'coding',
            functionName: 'add',
            tests: [{ name: 'sum', args: [2, 3], expected: 5 }],
        }, { category: 'javascript' });
        const runtime = createLocalTruthCodeRuntime();
        expect(parseTruthAnswerResponse(source).status).toBe('none');
        expect((await gradeTruthTask(task, source, runtime)).status).toBe('correct');
        expect((await gradeTruthTask(task, envelope(source), runtime)).status).toBe('correct');

        const quotedSource = 'const call = { "tool": "respond", "arguments": { "answer": 42 } };\n'
            + 'function add(a, b) { return a + b; }\nexport { add };';
        expect(parseTruthAnswerResponse(quotedSource).status).toBe('none');
        expect((await gradeTruthTask(task, quotedSource, runtime)).status).toBe('correct');
        expect(parseTruthAnswerResponse(`Here is ${envelope(42)}`).status).toBe('malformed');
    });

    it('gives every exact tool-shaped object precedence without bypassing real tool flows', async () => {
        const exactCall = { tool: 'add', arguments: { a: 1 } };
        const raw = JSON.stringify(exactCall);
        const task = makeTask({ type: 'exact', answer: exactCall });
        expect((await gradeTruthTask(task, raw)).status).toBe('correct');
        expect((await runOneShot(task, raw))?.state).toBe('correct');
        const conversation = await runConversation({ ...task, multiTurn: true }, [raw]);
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.result?.response).toBe(raw);
        expect(conversation.result?.toolTrace).toEqual([]);

        const toolTask = makeTask({ type: 'exact', answer: 'done' }, {
            tools: [{ name: 'add', result: { total: 2 } }],
            maxTurns: 3,
        });
        const flow = await runConversation(toolTask, [raw, 'done']);
        expect(flow.result?.state).toBe('correct');
        expect(flow.result?.toolTrace).toEqual([expect.objectContaining({
            name: 'add', status: 'simulated', result: { total: 2 },
        })]);
    });

    it('dispatches an authored case-variant Respond tool by its exact declared name', async () => {
        const task = makeTask({ type: 'exact', answer: 'done' }, {
            tools: [{ name: 'Respond', result: { ok: true } }],
            maxTurns: 3,
        });
        const call = '{"tool":"Respond","arguments":{}}';
        const conversation = await runConversation(task, [call, 'done']);
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.result?.toolTrace).toEqual([expect.objectContaining({
            name: 'Respond', status: 'simulated', result: { ok: true },
        })]);
        expect(conversation.histories[1]?.at(-1)).toEqual({
            role: 'user', content: '{"tool":"Respond","result":{"ok":true}}',
        });

        const unauthored = await runConversation(
            makeTask({ type: 'exact', answer: 'done' }, { multiTurn: true }),
            [call],
        );
        expect(unauthored.result?.state).toBe('incorrect');
        expect(unauthored.result?.gradeDetail).toContain('Malformed respond final answer');
    });

    it('preserves negative zero through respond serialization and exact grading', async () => {
        const enveloped = '{"tool":"respond","arguments":{"answer":-0}}';
        expect(parseTruthAnswerResponse(enveloped)).toMatchObject({ status: 'valid', response: '-0' });
        expect(truthAnswerText({ nested: [-0] })).toBe('{"nested":[-0]}');
        expect(truthAnswerText(0)).toBe('0');
        expect(truthAnswerText('0')).toBe('0');

        const negativeZeroTask = makeTask({ type: 'exact', answer: -0 });
        expect((await gradeTruthTask(negativeZeroTask, enveloped)).status).toBe('correct');
        const oneShot = await runOneShot(negativeZeroTask, enveloped);
        expect(oneShot?.state).toBe('correct');
        expect(oneShot?.response).toBe(enveloped);
        const conversation = await runConversation({ ...negativeZeroTask, multiTurn: true }, [enveloped]);
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.result?.response).toBe(enveloped);
        const nestedObjectTask = makeTask({ type: 'exact', answer: { value: -0 } });
        expect((await gradeTruthTask(
            nestedObjectTask,
            '{"tool":"respond","arguments":{"answer":{"value":-0}}}',
        )).status).toBe('correct');
        const nestedArrayTask = makeTask({ type: 'exact', answer: [-0] });
        expect((await gradeTruthTask(
            nestedArrayTask,
            '{"tool":"respond","arguments":{"answer":[-0]}}',
        )).status).toBe('correct');
        const zeroTask = makeTask({ type: 'exact', answer: 0 });
        expect((await gradeTruthTask(zeroTask, enveloped)).status).toBe('incorrect');
    });
});
