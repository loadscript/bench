import { describe, expect, it, vi } from 'vitest';
import type { BenchGeneration, BenchMessage, BenchProvider } from '../core/types';
import {
    TRUTH_ANSWER_PROTOCOL_SUFFIX,
    parseTruthAnswerResponse,
    withTruthAnswerProtocol,
} from './answer';
import { createLocalTruthCodeRuntime } from './code-runtime';
import { gradeTruthTask } from './grader';
import { TruthSuiteRunner, type TruthRunnerRunOptions, type TruthTaskResult } from './runner';
import type {
    TruthCodingTask,
    TruthGradingContext,
    TruthMathTask,
    TruthScienceTask,
    TruthTask,
} from './types';

const envelope = (answer: unknown): string => JSON.stringify({
    tool: 'respond',
    arguments: { answer },
});

const generation = (content: string): BenchGeneration => ({
    content,
    finishReason: 'stop',
    usage: { completionTokens: 1, promptTokens: 2, totalTokens: 3 },
});

const baseTask = (grader: TruthTask['grader']): TruthTask => ({
    id: 'answer-protocol-test',
    sectionLabel: 'Answer protocol',
    title: 'Answer protocol test',
    prompt: 'Return the requested answer.',
    difficulty: 'Easy',
    category: 'plugin',
    grader,
});

const mathTask = (answer = 42): TruthMathTask => ({
    ...baseTask({ type: 'math', answer }),
    category: 'math',
    grader: { type: 'math', answer },
});

const scienceTask = (): TruthScienceTask => ({
    ...baseTask({ type: 'science', answer: 'B', choices: ['a', 'b', 'c', 'd'] }),
    category: 'science',
    grader: { type: 'science', answer: 'B', choices: ['a', 'b', 'c', 'd'] },
});

const oneShotProvider = (content: string, onPrompt?: (prompt: string) => void): BenchProvider => ({
    model: 'answer/test',
    generate: async (prompt) => {
        onPrompt?.(prompt);
        return generation(content);
    },
});

const conversationProvider = (
    responses: readonly string[],
    histories: BenchMessage[][],
): BenchProvider => ({
    model: 'answer/test',
    generate: async () => generation('unused'),
    generateConversation: async (messages) => {
        histories.push(messages.map((message) => ({ ...message })));
        return generation(responses[Math.min(histories.length - 1, responses.length - 1)] ?? '');
    },
});

const runOneShot = async (task: TruthTask, content: string, grade?: TruthRunnerRunOptions['grade']) => {
    const results: TruthTaskResult[] = [];
    let prompted = '';
    await new TruthSuiteRunner().run({
        models: [{ id: 'model', label: 'Model', provider: oneShotProvider(content, (prompt) => { prompted = prompt; }) }],
        tasks: [task],
        clock: () => 0,
        ...(grade ? { grade } : {}),
        callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
    });
    return { result: results[0], prompted };
};

const runConversation = async (
    task: TruthTask,
    responses: readonly string[],
    options: { maxToolCalls?: number; grade?: TruthRunnerRunOptions['grade'] } = {},
) => {
    const results: TruthTaskResult[] = [];
    const histories: BenchMessage[][] = [];
    let gradingContext: TruthGradingContext | undefined;
    await new TruthSuiteRunner().run({
        models: [{ id: 'model', label: 'Model', provider: conversationProvider(responses, histories) }],
        tasks: [task],
        maxToolCalls: options.maxToolCalls,
        clock: () => 0,
        grade: options.grade ? async (task, response, runtime, context) => {
            gradingContext = context;
            return options.grade!(task, response, runtime, context);
        } : undefined,
        callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
    });
    return { result: results[0], histories, gradingContext };
};

describe('Truth answer protocol', () => {
    it('adds one idempotent instruction without mutating the source prompt', () => {
        const prompt = 'Return 42.';
        const once = withTruthAnswerProtocol(prompt);
        expect(once).toBe(`${prompt}${TRUTH_ANSWER_PROTOCOL_SUFFIX}`);
        expect(withTruthAnswerProtocol(once)).toBe(once);
        expect(prompt).toBe('Return 42.');
        expect(once).toContain('"tool":"respond"');
        expect(once).toContain('sole argument');
        expect(once).toContain('only the exact requested plain-text answer');
    });

    it('normalizes every JSON answer kind and all whole fence forms', () => {
        const cases = [
            ['text', 'hello', 'hello'],
            ['empty string', '', ''],
            ['number', 42, '42'],
            ['boolean', false, 'false'],
            ['null', null, 'null'],
            ['array', [1, 'x'], '[1,"x"]'],
            ['object', { a: 1 }, '{"a":1}'],
        ] as const;
        for (const [, answer, expected] of cases) {
            const parsed = parseTruthAnswerResponse(envelope(answer));
            expect(parsed.status).toBe('valid');
            if (parsed.status === 'valid') {
                expect(parsed.answer).toEqual(answer);
                expect(parsed.response).toBe(expected);
            }
        }
        for (const language of ['json', 'tool', 'tool_call', '']) {
            const opening = language ? `\`\`\`${language}\n` : '```\n';
            const parsed = parseTruthAnswerResponse(`${opening}${envelope(42)}\n\`\`\``);
            expect(parsed).toMatchObject({ status: 'valid', response: '42' });
        }
        expect(parseTruthAnswerResponse(`\`\`\`json${envelope(42)}\n\`\`\``)).toMatchObject({
            status: 'valid', response: '42',
        });
        const encodedArguments = JSON.stringify({
            tool: 'respond',
            arguments: JSON.stringify({ answer: 'encoded' }),
        });
        expect(parseTruthAnswerResponse(encodedArguments)).toMatchObject({
            status: 'valid', answer: 'encoded', response: 'encoded',
        });
        expect(parseTruthAnswerResponse('{"answer":42}')).toEqual({ status: 'none' });
        expect(parseTruthAnswerResponse('{"tool":"add","arguments":{"a":1}}')).toEqual({ status: 'none' });
        expect(parseTruthAnswerResponse('tool: "respond"')).toEqual({ status: 'none' });
    });

    it('rejects prose, multiple envelopes/fences, malformed fields, and non-finite numbers', () => {
        const valid = envelope(42);
        const malformed = [
            `Here is ${valid}`,
            `${valid}\n${valid}`,
            `[${valid},${valid}]`,
            `\`\`\`json\n${valid}\n\`\`\`\n\`\`\`json\n${valid}\n\`\`\``,
            '{"tool":"respond"}',
            '{"tool":"respond","arguments":{}}',
            '{"tool":"respond","arguments":{"answer":42,"extra":true}}',
            '{"tool":"respond","arguments":{"answer":42},"extra":true}',
            '{"tool":"respond","arguments":',
            '"tool":"respond","arguments":{"answer":42}',
            '{"tool":"Respond","arguments":{"answer":42}}',
            '{"tool":" respond ","arguments":{"answer":42}}',
            '{"tool":"respond","arguments":{"answer":1e400}}',
            `\`\`\`javascript\n${valid}\n\`\`\``,
            `prose\n\`\`\`json\n${valid}\n\`\`\``,
        ];
        for (const response of malformed) {
            expect(parseTruthAnswerResponse(response).status).toBe('malformed');
        }
    });
});

describe('plain-text and structured grading compatibility', () => {
    it('accepts only whole safe math integers and retains boxed behavior', async () => {
        const task = mathTask(42);
        for (const response of ['42', '  +42\n', envelope(42), `\`\`\`json\n${envelope(42)}\n\`\`\``]) {
            expect((await gradeTruthTask(task, response)).status).toBe('correct');
        }
        for (const response of ['43', '42.0', 'The answer is 42', '42 43', '9007199254740992', envelope(43)]) {
            expect((await gradeTruthTask(task, response)).status).toBe('incorrect');
        }
        expect((await gradeTruthTask(task, 'work \\boxed{42}')).status).toBe('correct');
        expect((await gradeTruthTask(task, '\\boxed{42} then \\boxed{43}')).status).toBe('incorrect');
    });

    it('accepts one whole science letter case-insensitively and rejects prose', async () => {
        const task = scienceTask();
        for (const response of ['B', ' b \n', 'Answer: B', envelope('b')]) {
            expect((await gradeTruthTask(task, response)).status).toBe('correct');
        }
        for (const response of ['A', 'B because it is correct', 'B C', 'Answer: Z', envelope('A')]) {
            expect((await gradeTruthTask(task, response)).status).toBe('incorrect');
        }
    });

    it('accepts whole JSON exact values and preserves exact respond-shaped objects', async () => {
        const cases = [
            [42, '42'],
            [true, 'true'],
            [null, 'null'],
            [[1, 'x'], '[1,"x"]'],
            [{ a: 1 }, '{"a":1}'],
        ] as const;
        for (const [answer, raw] of cases) {
            const task = baseTask({ type: 'exact', answer });
            expect((await gradeTruthTask(task, raw)).status).toBe('correct');
            expect((await gradeTruthTask(task, `\`\`\`json\n${raw}\n\`\`\``)).status).toBe('correct');
            expect((await gradeTruthTask(task, `\`\`\`\n${raw}\n\`\`\``)).status).toBe('correct');
            expect((await gradeTruthTask(task, envelope(answer))).status).toBe('correct');
        }
        const exactEnvelope = { tool: 'respond', arguments: { answer: 42 } };
        const objectTask = baseTask({ type: 'exact', answer: exactEnvelope });
        expect((await gradeTruthTask(objectTask, envelope(42))).status).toBe('correct');
        expect((await gradeTruthTask(objectTask, `\`\`\`tool\n${envelope(42)}\n\`\`\``)).status).toBe('correct');
        const encodedEnvelope = JSON.stringify({
            tool: 'respond', arguments: JSON.stringify({ answer: 42 }),
        });
        expect((await gradeTruthTask(objectTask, encodedEnvelope)).status).toBe('correct');
        const encodedExactTask = baseTask({
            type: 'exact', answer: { tool: 'respond', arguments: JSON.stringify({ answer: 42 }) },
        });
        expect((await gradeTruthTask(encodedExactTask, encodedEnvelope)).status).toBe('correct');
        const emptyStringTask = baseTask({ type: 'exact', answer: '' });
        expect((await gradeTruthTask(emptyStringTask, envelope(''))).status).toBe('correct');
        const bareObjectTask = baseTask({ type: 'exact', answer: 42 });
        expect((await gradeTruthTask(bareObjectTask, '{"answer":42}')).status).toBe('incorrect');
        const ordinaryObjectTask = baseTask({ type: 'exact', answer: { answer: 42 } });
        expect((await gradeTruthTask(ordinaryObjectTask, '{"answer":42}')).status).toBe('correct');
        const nestedEnvelopeTask = baseTask({ type: 'exact', answer: exactEnvelope });
        expect((await gradeTruthTask(nestedEnvelopeTask, envelope(exactEnvelope))).status).toBe('correct');
        const exactArrayTask = baseTask({ type: 'exact', answer: [exactEnvelope] });
        expect((await gradeTruthTask(exactArrayTask, JSON.stringify([exactEnvelope]))).status).toBe('correct');
    });

    it('distinguishes a reused normalized context from a new raw response', async () => {
        const task = mathTask(42);
        const outer = envelope(envelope(42));
        const inner = envelope(42);
        const context: TruthGradingContext = {
            task,
            response: outer,
            finalResponse: outer,
            transcript: [
                { role: 'user', content: task.prompt },
                { role: 'assistant', content: outer },
            ],
            toolTrace: [], toolCalls: [], turns: [],
        };
        expect((await gradeTruthTask(task, outer, undefined, context)).status).toBe('incorrect');
        context.response = inner;
        context.finalResponse = inner;
        context.transcript = [
            { role: 'user', content: task.prompt },
            { role: 'assistant', content: inner },
        ];
        expect((await gradeTruthTask(task, inner, undefined, context)).status).toBe('correct');
    });

    it('executes an entire unfenced coding response but not explanatory prose', async () => {
        const task: TruthCodingTask = {
            ...baseTask({
                type: 'coding',
                functionName: 'add',
                tests: [{ name: 'sum', args: [2, 3], expected: 5 }],
            }),
            category: 'javascript',
            grader: {
                type: 'coding',
                functionName: 'add',
                tests: [{ name: 'sum', args: [2, 3], expected: 5 }],
            },
        };
        const source = 'function add(a, b) { return a + b; }';
        const runtime = createLocalTruthCodeRuntime();
        expect((await gradeTruthTask(task, source, runtime)).status).toBe('correct');
        expect((await gradeTruthTask(task, envelope(source), runtime)).status).toBe('correct');
        expect((await gradeTruthTask(task, `Here is the code: ${source}`, runtime)).status).toBe('incorrect');
        expect((await gradeTruthTask(task, `\`\`\`python\n${source}\n\`\`\``, runtime)).status).toBe('incorrect');
    });

    it('gives custom graders normalized responses while retaining raw transcripts', async () => {
        let seen: TruthGradingContext | undefined;
        const task = baseTask({
            type: 'custom',
            grade: (context) => {
                seen = context;
                return { status: 'correct', detail: 'normalized' };
            },
        });
        const raw = envelope({ b: [2], a: true });
        const result = await gradeTruthTask(task, raw);
        expect(result.status).toBe('correct');
        expect(seen?.response).toBe('{"b":[2],"a":true}');
        expect(seen?.finalResponse).toBe('{"b":[2],"a":true}');
        expect(seen?.transcript).toEqual([
            { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
            { role: 'assistant', content: raw },
        ]);

        // A submitted string is data, even when that string is itself another
        // respond envelope; the runner/grader marker must prevent a second unwrap.
        const nestedRaw = envelope(envelope(42));
        const nestedMath = await gradeTruthTask(mathTask(42), nestedRaw);
        expect(nestedMath.status).toBe('incorrect');
        let nestedSeen: TruthGradingContext | undefined;
        const nestedTask = baseTask({
            type: 'custom',
            grade: (context) => {
                nestedSeen = context;
                return true;
            },
        });
        expect((await gradeTruthTask(nestedTask, nestedRaw)).status).toBe('correct');
        expect(nestedSeen?.response).toBe(envelope(42));
        const supplied: TruthGradingContext = {
            task, response: 'plain', finalResponse: 'plain', transcript: [], toolTrace: [], toolCalls: [], turns: [],
        };
        let identity: TruthGradingContext | undefined;
        const identityTask = baseTask({
            type: 'custom', grade: (context) => { identity = context; return true; },
        });
        await gradeTruthTask(identityTask, 'plain', undefined, supplied);
        expect(identity).toBe(supplied);
        const wrapped = await runOneShot(mathTask(42), nestedRaw, async (task, response, runtime, context) =>
            gradeTruthTask(task, response, runtime, { ...context! }));
        expect(wrapped.result?.state).toBe('incorrect');
        const deepWrapped = await runOneShot(mathTask(42), nestedRaw, async (task, response, runtime, context) =>
            gradeTruthTask(task, response, runtime, {
                ...context!,
                transcript: context!.transcript.map((message) => ({ ...message })),
                turns: context!.turns.map((turn) => ({ ...turn })),
            }));
        expect(deepWrapped.result?.state).toBe('incorrect');
    });
});

describe('runner answer protocol parity and artifacts', () => {
    it('uses the prompted suffix and raw artifacts in one-shot and conversation paths', async () => {
        const task = mathTask(42);
        const oneShot = await runOneShot(task, envelope(42));
        expect(oneShot.result?.state).toBe('correct');
        expect(oneShot.result?.response).toBe(envelope(42));
        expect(oneShot.prompted).toBe(withTruthAnswerProtocol(task.prompt));
        expect(oneShot.result?.transcript?.[0]).toEqual({ role: 'user', content: oneShot.prompted });
        expect(oneShot.result?.transcript?.[1]).toEqual({ role: 'assistant', content: envelope(42) });

        const conversation = await runConversation({ ...task, multiTurn: true }, [envelope(42)], { maxToolCalls: 0 });
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.result?.response).toBe(envelope(42));
        expect(conversation.result?.turns?.[0]?.response).toBe(envelope(42));
        expect(conversation.result?.toolTrace).toEqual([]);
        expect(conversation.histories[0]).toEqual([{ role: 'user', content: withTruthAnswerProtocol(task.prompt) }]);
        expect(task.prompt).toBe('Return the requested answer.');
    });

    it('normalizes custom grading contexts without changing raw result or transcript content', async () => {
        const raw = envelope(['done', 2]);
        const task = { ...baseTask({ type: 'exact', answer: 'unused' }), multiTurn: true };
        const conversation = await runConversation(task, [raw], {
            grade: async () => ({ status: 'correct', detail: 'normalized custom grade' }),
        });
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.result?.response).toBe(raw);
        expect(conversation.result?.transcript?.at(-1)).toEqual({ role: 'assistant', content: raw });
        expect(conversation.gradingContext?.response).toBe('["done",2]');
        expect(conversation.gradingContext?.finalResponse).toBe('["done",2]');
        expect(conversation.gradingContext?.transcript?.at(-1)).toEqual({ role: 'assistant', content: raw });
    });

    it('preserves scripted turns and does not trace or cap the respond protocol', async () => {
        const task = {
            ...baseTask({ type: 'exact', answer: 'done' }),
            turns: [{ content: 'Follow up' }],
            maxTurns: 5,
        };
        const first = envelope('intermediate');
        const second = envelope('done');
        const conversation = await runConversation(task, [first, second]);
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.histories).toHaveLength(2);
        expect(conversation.histories[1]).toEqual([
            { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
            { role: 'assistant', content: first },
            { role: 'user', content: 'Follow up' },
        ]);
        expect(conversation.result?.toolTrace).toEqual([]);

        const toolTask = {
            ...baseTask({ type: 'exact', answer: 'done' }),
            tools: [{ name: 'add', result: { total: 5 } }],
            maxTurns: 5,
        };
        const withTool = await runConversation(toolTask, [
            '{"tool":"add","arguments":{"a":2,"b":3}}',
            envelope('done'),
        ], { maxToolCalls: 1 });
        expect(withTool.result?.state).toBe('correct');
        expect(withTool.result?.toolTrace).toHaveLength(1);
        expect(withTool.result?.toolTrace?.[0]?.name).toBe('add');
    });

    it('preserves an authored respond tool collision', async () => {
        const task = {
            ...baseTask({ type: 'exact', answer: 'done' }),
            tools: [{ name: 'respond', result: { ok: true } }],
            maxTurns: 3,
        };
        const conversation = await runConversation(task, [envelope('ignored'), 'done']);
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.result?.toolTrace).toEqual([expect.objectContaining({
            name: 'respond', status: 'simulated', result: { ok: true },
        })]);
    });

    it('preserves exact respond-shaped objects through both runner paths', async () => {
        const exactEnvelope = { tool: 'respond', arguments: { answer: 42 } };
        const task = baseTask({ type: 'exact', answer: exactEnvelope });
        const oneShot = await runOneShot(task, envelope(42));
        expect(oneShot.result?.state).toBe('correct');
        expect(oneShot.result?.response).toBe(envelope(42));
        const conversation = await runConversation({ ...task, multiTurn: true }, [envelope(42)]);
        expect(conversation.result?.state).toBe('correct');
        expect(conversation.result?.response).toBe(envelope(42));
        expect(conversation.result?.toolTrace).toEqual([]);
    });

    it('returns deterministic incorrect results for malformed respond submissions', async () => {
        const grade = vi.fn(async () => ({ status: 'correct' as const, detail: 'must not rescue' }));
        const task = baseTask({ type: 'exact', answer: 42 });
        const oneShot = await runOneShot(task, '{"tool":"respond","arguments":{}}', grade);
        expect(oneShot.result?.state).toBe('incorrect');
        expect(oneShot.result?.gradeDetail).toContain('Malformed respond final answer');

        const conversation = await runConversation(
            { ...task, multiTurn: true },
            ['{"tool":"respond","arguments":{}}'],
            { grade },
        );
        expect(conversation.result?.state).toBe('incorrect');
        expect(conversation.result?.gradeDetail).toContain('Malformed respond final answer');
        expect(conversation.gradingContext).toBeUndefined();
        expect(grade).not.toHaveBeenCalled();
    });
});
