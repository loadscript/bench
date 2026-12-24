import { describe, expect, it, vi } from 'vitest';
import { createDemoTransport } from '../dashboard/plugins/demo-transport';
import type { DemoCatalogModel } from '../dashboard/plugins/demo-catalog';
import type { BenchGeneration, BenchMessage, BenchProvider } from '../core/types';
import { createTruthSuiteFromPlugins, discoverTruthSuite } from './discovery';
import { gradeTruthTask } from './grader';
import { truthCategoryMetadata } from './metadata';
import { TruthSuiteRunner, formatToolResultMessage, type TruthTaskResult } from './runner';
import { getTruthTasks, TRUTH_QUESTION_PLUGINS, TRUTH_TASKS } from './tasks';
import type {
    TruthGradingContext,
    TruthTask,
    TruthToolTraceEntry,
} from './types';
import { getQuestionTasks } from '../questions/catalog';
import { withTruthAnswerProtocol } from './answer';

const generation = (
    content: string,
    completionTokens = 1,
    promptTokens = 2,
    reasoning?: string,
): BenchGeneration => ({
    content,
    ...(reasoning ? { reasoning } : {}),
    finishReason: 'stop',
    usage: { completionTokens, promptTokens, totalTokens: completionTokens + promptTokens },
});

const taskById = (id: string): TruthTask => {
    const task = TRUTH_TASKS.find((candidate) => candidate.id === id);
    if (!task) throw new Error(`Missing task ${id}`);
    return task;
};

const traceEntry = (
    name: string,
    args: unknown,
    result: unknown,
    turn = 1,
): TruthToolTraceEntry => ({
    turn,
    name,
    tool: name,
    arguments: args,
    args,
    result,
    status: 'simulated',
});

const gradingContext = (
    task: TruthTask,
    response: string,
    toolTrace: readonly TruthToolTraceEntry[],
): TruthGradingContext => ({
    task,
    response,
    finalResponse: response,
    transcript: [],
    toolTrace,
    toolCalls: toolTrace,
    turns: [],
});

const conversationProvider = (
    responses: readonly string[],
    histories: BenchMessage[][],
    onTurn?: (turn: number) => void,
): BenchProvider => ({
    model: 'correction/demo',
    generate: async () => generation('unused'),
    generateConversation: async (messages) => {
        histories.push(messages.map((message) => ({ ...message })));
        const turn = histories.length;
        onTurn?.(turn);
        return generation(responses[Math.min(turn - 1, responses.length - 1)] ?? '', 1, 2);
    },
});

const runResponses = async (task: TruthTask, responses: readonly string[]) => {
    const results: TruthTaskResult[] = [];
    const histories: BenchMessage[][] = [];
    await new TruthSuiteRunner().run({
        models: [{ id: 'model', label: 'Model', provider: conversationProvider(responses, histories) }],
        tasks: [task],
        clock: () => 0,
        callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
    });
    if (results.length !== 1) throw new Error(`Expected one result for ${task.id}`);
    return { result: results[0]!, histories };
};

const runOneShotGraderFailure = async (streaming: boolean) => {
    const task: TruthTask = {
        id: 'one-shot-grader-exploded',
        sectionLabel: 'Correction',
        title: 'One-shot grader failure',
        prompt: 'Return yes.',
        difficulty: 'Easy',
        category: 'plugin',
        grader: { type: 'exact', answer: 'yes' },
    };
    let now = 0;
    const results: TruthTaskResult[] = [];
    const modelElapsed: number[] = [];
    const taskStarts: string[] = [];
    const provider: BenchProvider = {
        model: 'correction/demo',
        generate: async (_prompt, onUpdate) => {
            now += 5;
            if (streaming) {
                onUpdate?.('y');
                onUpdate?.('es');
            }
            return {
                content: 'yes',
                reasoning: 'retained reasoning',
                finishReason: 'stop',
                usage: { completionTokens: 3, promptTokens: 4, totalTokens: 7 },
            };
        },
    };
    await new TruthSuiteRunner().run({
        models: [{ id: 'model', label: 'Model', provider }],
        tasks: [task],
        clock: () => now,
        grade: async () => {
            now += 9;
            throw new Error('grader exploded');
        },
        callbacks: {
            onTaskStart: (modelId, taskId) => taskStarts.push(`${modelId}:${taskId}`),
            onTaskComplete: (_modelId, result) => results.push(result),
            onModelComplete: (_modelId, elapsed) => modelElapsed.push(elapsed),
        },
    });
    return { results, modelElapsed, taskStarts };
};

describe('focused independent-review corrections', () => {
    it('rejects London weather arguments even when the final text names Paris', async () => {
        const task = taskById('tool-usage-simulated-weather-lookup');
        const trace = [traceEntry('weather', { city: 'London' }, { city: 'Paris', temperatureC: 21 })];
        const result = await gradeTruthTask(
            task,
            'Paris: 21 °C.',
            undefined,
            gradingContext(task, 'Paris: 21 °C.', trace),
        );
        expect(result).toEqual({
            status: 'incorrect',
            detail: 'Expected exactly 1 simulated tool call(s): weather arguments {"city":"Paris"} → result {"city":"Paris","temperatureC":21}. Received 1 call(s).',
        });
    });

    it('rejects add(10,20) returning 30 while the final answer says 7', async () => {
        const task = taskById('tool-usage-scripted-arithmetic-follow-up');
        const trace = [traceEntry('add', { a: 10, b: 20 }, { total: 30 })];
        const result = await gradeTruthTask(
            task,
            'The total is 7.',
            undefined,
            gradingContext(task, 'The total is 7.', trace),
        );
        expect(result).toEqual({
            status: 'incorrect',
            detail: 'Expected exactly 1 simulated tool call(s): add arguments {"a":3,"b":4} → result {"total":7}. Received 1 call(s).',
        });
    });

    it('rejects an initial wrong call even when a retry has the expected call', async () => {
        const task = taskById('tool-usage-simulated-weather-lookup');
        const trace = [
            traceEntry('weather', { city: 'London' }, { city: 'London', temperatureC: 14 }, 1),
            traceEntry('weather', { city: 'Paris' }, { city: 'Paris', temperatureC: 21 }, 2),
        ];
        const result = await gradeTruthTask(
            task,
            'Paris: 21 °C.',
            undefined,
            gradingContext(task, 'Paris: 21 °C.', trace),
        );
        expect(result).toEqual({
            status: 'incorrect',
            detail: 'Expected exactly 1 simulated tool call(s): weather arguments {"city":"Paris"} → result {"city":"Paris","temperatureC":21}. Received 2 call(s).',
        });
    });

    it('verifies wrong-argument weather and add calls from actual harness traces', async () => {
        const weather = await runResponses(taskById('tool-usage-simulated-weather-lookup'), [
            '{"tool":"weather","arguments":{"city":"London"}}',
            'Paris: 21 °C.',
        ]);
        expect(weather.result).toMatchObject({
            state: 'incorrect',
            response: 'Paris: 21 °C.',
            gradeDetail: 'Expected exactly 1 simulated tool call(s): weather arguments {"city":"Paris"} → result {"city":"Paris","temperatureC":21}. Received 1 call(s).',
            toolTrace: [traceEntry('weather', { city: 'London' }, { city: 'London', temperatureC: 14 })],
        });

        const add = await runResponses(taskById('tool-usage-scripted-arithmetic-follow-up'), [
            '{"tool":"add","arguments":{"a":10,"b":20}}',
            'The total is 7.',
            'The total is 7.',
        ]);
        expect(add.result).toMatchObject({
            state: 'incorrect',
            response: 'The total is 7.',
            gradeDetail: 'Expected exactly 1 simulated tool call(s): add arguments {"a":3,"b":4} → result {"total":7}. Received 1 call(s).',
            toolTrace: [traceEntry('add', { a: 10, b: 20 }, { total: 30 })],
        });
        expect(add.histories).toHaveLength(3);
    });

    it('requires the calculator simulation for coding-tool-add instead of accepting 42 alone', async () => {
        const task = taskById('coding-tool-add');
        const results: TruthTaskResult[] = [];
        const histories: BenchMessage[][] = [];
        await new TruthSuiteRunner().run({
            models: [{
                id: 'model',
                label: 'Model',
                provider: conversationProvider(['42'], histories),
            }],
            tasks: [task],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
        });
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            state: 'incorrect',
            response: '42',
            gradeDetail: 'Expected exactly 1 simulated tool call(s): calculator arguments {"a":19,"b":23} → result {"value":42}. Received 0 call(s).',
            toolTrace: [],
        });
    });

    it('grades coding-tool-add correctly after the required calculator simulation', async () => {
        const { result } = await runResponses(taskById('coding-tool-add'), [
            '{"tool":"calculator","arguments":{"a":19,"b":23}}',
            '42',
        ]);
        expect(result).toMatchObject({
            state: 'correct',
            response: '42',
            gradeDetail: 'Verified 1 exact simulated tool call(s) and the final response.',
            toolTrace: [traceEntry('calculator', { a: 19, b: 23 }, { value: 42 })],
        });
    });

    it('accepts the exact successful weather call, simulation, and final answer', async () => {
        const task = taskById('tool-usage-simulated-weather-lookup');
        const trace = [traceEntry('weather', { city: 'Paris' }, { city: 'Paris', temperatureC: 21 })];
        const result = await gradeTruthTask(
            task,
            'Paris: 21 °C.',
            undefined,
            gradingContext(task, 'Paris: 21 °C.', trace),
        );
        expect(result).toEqual({
            status: 'correct',
            detail: 'Verified 1 exact simulated tool call(s) and the final response.',
        });
    });

    it('uses exact known-answer grading for Python, Rust, and Java source', async () => {
        const cases = [
            {
                id: 'python-double-output',
                response: 'double = "value * 2"',
                answer: '8',
            },
            {
                id: 'rust-greet-output',
                response: 'fn greet() { format!("wrong") }',
                answer: 'Hello, Ada',
            },
            {
                id: 'java-double-output',
                response: 'static void double(...)',
                answer: '10',
            },
        ] as const;
        for (const testCase of cases) {
            const task = taskById(testCase.id);
            if (task.grader.type !== 'exact') throw new Error(`Expected exact grader for ${testCase.id}`);
            expect(task.grader.answer).toBe(testCase.answer);
            expect(task.execution).toBe('plugin');
            expect(await gradeTruthTask(task, testCase.response)).toEqual({
                status: 'incorrect',
                detail: `Expected exact answer “${testCase.answer}”, received “${testCase.response}”.`,
            });
        }
        const nonNative = TRUTH_TASKS.filter((task) => ['python', 'rust', 'java'].includes(task.category));
        // Corpus expansion may add tasks, but every non-native task must retain
        // exact known-answer grading and each language must have the full floor.
        expect(nonNative.map((task) => task.grader.type)).toEqual(
            nonNative.map(() => 'exact'),
        );
        for (const category of ['python', 'rust', 'java']) {
            const categoryTasks = nonNative.filter((task) => task.category === category);
            expect(categoryTasks.length).toBeGreaterThanOrEqual(30);
            expect(categoryTasks.map((task) => task.grader.type)).toEqual(
                categoryTasks.map(() => 'exact'),
            );
        }
        expect(nonNative.map((task) => task.id)).toEqual(expect.arrayContaining([
            'python-double-output', 'python-greet-output', 'python-total-output',
            'rust-double-output', 'rust-greet-output',
            'java-double-output', 'java-greet-output',
        ]));
    });

    it('rejects malformed category plugins, unknown graders, and mixed named exports', () => {
        const valid = {
            id: 'broken-valid',
            title: 'Valid',
            prompt: 'Return valid.',
            answer: 'valid',
        };
        expect(() => discoverTruthSuite({
            '../questions/broken/index.ts': {
                default: { id: 'broken', questions: [] },
            },
        }, {})).toThrow(/broken\/index\.ts.*needs id, title/);
        expect(() => discoverTruthSuite({
            '../questions/broken/index.ts': {
                default: {
                    id: 'broken', title: 'Broken', section: 'Broken', order: 1,
                    questions: [{ ...valid, grader: { type: 'not-a-grader' } }],
                },
            },
        }, {})).toThrow(/broken\/index\.ts.*grader\.type is unknown/);
        expect(() => discoverTruthSuite({
            '../questions/broken/index.ts': {
                questions: [valid, { id: 'broken-malformed', title: 'Malformed' }],
            },
        }, {})).toThrow(/broken\/index\.ts.*question 2 needs a title and prompt/);
        expect(() => discoverTruthSuite({}, {
            '../questions/alpha/drop.question.ts': {
                questions: [valid, { id: 'alpha-malformed', title: 'Malformed' }],
            },
        })).toThrow(/drop\.question\.ts.*entry 2 needs a title and prompt/);
    });

    it('keeps coding lookup bound to the real Coding plugin', () => {
        // Both public lookup adapters must return the same complete dynamic
        // Coding list while retaining the original two explicit task IDs.
        const codingTasks = getTruthTasks('coding');
        const codingIds = codingTasks.map((task) => task.id);
        expect(codingIds).toEqual(expect.arrayContaining([
            'coding-tool-add', 'coding-design-review',
        ]));
        expect(codingTasks.length).toBeGreaterThanOrEqual(30);
        expect(codingTasks.map((task) => task.category)).toEqual(
            codingTasks.map(() => 'coding'),
        );
        expect(getQuestionTasks('coding').map((task) => task.id)).toEqual(codingIds);
        expect(getQuestionTasks('coding')).toHaveLength(codingTasks.length);
        expect(getTruthTasks('javascript')).toHaveLength(50);
        expect(truthCategoryMetadata('coding').id).toBe('coding');
        expect(getTruthTasks('instruction')).toEqual([]);
    });

    it('keeps explicit Tool Usage and non-native IDs stable when questions are reordered', () => {
        const knownIdsByCategory = {
            'tool-usage': [
                'tool-usage-scripted-arithmetic-follow-up',
                'tool-usage-simulated-weather-lookup',
            ],
            python: ['python-total-output', 'python-greet-output', 'python-double-output'],
        };
        for (const category of ['tool-usage', 'python'] as const) {
            const plugin = TRUTH_QUESTION_PLUGINS.find((candidate) => candidate.id === category);
            if (!plugin) throw new Error(`Missing ${category} plugin`);
            const knownIds = knownIdsByCategory[category];
            // These categories require explicit stable IDs. Reverse the source
            // list and derive the complete expected sequence without a short
            // hard-coded array that would reject later corpus additions.
            const reversedQuestions = [...plugin.questions].reverse();
            const expectedIds = reversedQuestions.map((question, index) => {
                if (question.id === undefined) {
                    throw new Error(`Missing explicit ${category} ID at reversed position ${index + 1}`);
                }
                return String(question.id);
            });
            const suite = createTruthSuiteFromPlugins([{
                ...plugin,
                questions: reversedQuestions,
            }]);
            const reversedIds = suite.tasks.map((task) => task.id);
            expect(reversedIds).toEqual(expectedIds);
            expect(reversedIds).toEqual(expect.arrayContaining(knownIds));
            expect(reversedIds).toHaveLength(plugin.questions.length);
            expect(reversedIds.length).toBeGreaterThanOrEqual(30);
            expect(reversedIds.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);
        }
    });

    it('retains one-shot generation artifacts when grading throws for streaming and non-streaming providers', async () => {
        for (const streaming of [false, true]) {
            const { results, modelElapsed, taskStarts } = await runOneShotGraderFailure(streaming);
            expect(results).toEqual([{
                modelId: 'model',
                taskId: 'one-shot-grader-exploded',
                state: 'error',
                response: 'yes',
                reasoning: 'retained reasoning',
                completionTokens: 3,
                promptTokens: 4,
                totalTokens: 7,
                tokenSource: 'provider',
                durationMs: 14,
                finishReason: 'stop',
                error: 'grader exploded',
                transcript: [
                    { role: 'user', content: withTruthAnswerProtocol('Return yes.') },
                    { role: 'assistant', content: 'yes' },
                ],
                turns: [],
                turnDurationsMs: [],
                toolTrace: [],
                toolCalls: [],
            }]);
            expect(modelElapsed).toEqual([14]);
            expect(taskStarts).toEqual(['model:one-shot-grader-exploded']);
        }
    });

    it('retains conversation artifacts and tokens when the final grader throws', async () => {
        const task: TruthTask = {
            ...taskById('tool-usage-simulated-weather-lookup'),
            id: 'grader-exploded',
        };
        let now = 0;
        const results: TruthTaskResult[] = [];
        const modelElapsed: number[] = [];
        let calls = 0;
        const provider: BenchProvider = {
            model: 'correction/demo',
            generate: async () => generation('unused'),
            generateConversation: async () => {
                calls += 1;
                now += 2;
                return calls === 1
                    ? generation('{"tool":"weather","arguments":{"city":"Paris"}}', 2, 3, 'call reasoning')
                    : generation('Paris: 21 °C.', 5, 7, 'final reasoning');
            },
        };
        await new TruthSuiteRunner().run({
            models: [{ id: 'model', label: 'Model', provider }],
            tasks: [task],
            clock: () => now,
            grade: async () => {
                now += 9;
                throw new Error('grader exploded');
            },
            callbacks: {
                onTaskComplete: (_modelId, result) => results.push(result),
                onModelComplete: (_modelId, elapsed) => modelElapsed.push(elapsed),
            },
        });
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            taskId: 'grader-exploded',
            state: 'error',
            response: 'Paris: 21 °C.',
            reasoning: 'final reasoning',
            error: 'grader exploded',
            completionTokens: 7,
            promptTokens: 10,
            totalTokens: 17,
            tokenSource: 'provider',
            durationMs: 13,
            turnDurationsMs: [2, 2],
        });
        expect(results[0]?.transcript).toEqual([
            { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
            { role: 'assistant', content: '{"tool":"weather","arguments":{"city":"Paris"}}' },
            { role: 'user', content: formatToolResultMessage('weather', { city: 'Paris', temperatureC: 21 }) },
            { role: 'assistant', content: 'Paris: 21 °C.' },
        ]);
        expect(results[0]?.turns).toHaveLength(2);
        expect(results[0]?.toolTrace).toEqual([
            traceEntry('weather', { city: 'Paris' }, { city: 'Paris', temperatureC: 21 }),
        ]);
        expect(modelElapsed).toEqual([13]);
    });

    it('runs the actual offline demo transport through a simulated tool exchange', async () => {
        const task = taskById('tool-usage-simulated-weather-lookup');
        const profile: DemoCatalogModel = {
            id: 'demo/correction', object: 'model', ttftMs: 0, stepMs: 0, totalWords: 2,
        };
        const transport = createDemoTransport(profile, async () => {});
        if (!transport.generateConversation) throw new Error('Demo conversation transport missing');
        const histories: BenchMessage[][] = [];
        const generateConversation = vi.fn(async (
            messages: BenchMessage[],
            onUpdate?: (chunk: string) => void,
            signal?: AbortSignal,
        ) => {
            histories.push(messages.map((message) => ({ ...message })));
            return transport.generateConversation?.(messages, onUpdate, signal) ?? generation('missing');
        });
        const results: TruthTaskResult[] = [];
        await new TruthSuiteRunner().run({
            models: [{
                id: 'demo', label: 'Demo',
                provider: { ...transport, generateConversation },
            }],
            tasks: [task],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
        });
        expect(generateConversation).toHaveBeenCalledTimes(2);
        expect(histories).toEqual([
            [{ role: 'user', content: withTruthAnswerProtocol(task.prompt) }],
            [
                { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
                { role: 'assistant', content: '{"tool":"weather","arguments":{"city":"Paris"}}' },
                { role: 'user', content: formatToolResultMessage('weather', { city: 'Paris', temperatureC: 21 }) },
            ],
        ]);
        expect(results).toHaveLength(1);
        expect(results[0]).toMatchObject({
            state: 'correct',
            response: 'Paris: 21 °C.',
            gradeDetail: 'Verified 1 exact simulated tool call(s) and the final response.',
            toolTrace: [traceEntry('weather', { city: 'Paris' }, { city: 'Paris', temperatureC: 21 })],
        });
        const secondHistoryCharacters = histories[1]?.reduce((sum, message) => sum + message.content.length, 0) ?? 0;
        expect(results[0]?.turns?.[1]?.promptTokens).toBe(Math.ceil(secondHistoryCharacters / 4));
    });
});
