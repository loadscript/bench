import { describe, expect, it, vi } from 'vitest';
import type { BenchGeneration, BenchMessage, BenchProvider } from '../../core/types';
import type {
    TruthQuestionDefinition,
    TruthTask,
    TruthTool,
    TruthToolSimulationContext,
} from '../../truth/types';
import { category } from './index';
import {
    additionalToolUsageSpecs,
    type ToolUsageCallSpec,
} from './question-data';
import { TruthSuiteRunner, formatToolResultMessage, type TruthTaskResult } from '../../truth/runner';
import { withTruthAnswerProtocol } from '../../truth/answer';

// Keep this focused file independent of the concurrently edited default suite.
// The runner still executes the real tool parser, simulator, history replay,
// and custom grader; only its unused default task catalog is mocked away.
vi.mock('../../truth/tasks', () => ({ TRUTH_TASKS: [] }));

const ORIGINAL_IDS = [
    'tool-usage-simulated-weather-lookup',
    'tool-usage-scripted-arithmetic-follow-up',
] as const;

const generation = (content: string): BenchGeneration => ({
    content,
    finishReason: 'stop',
    usage: { completionTokens: 1, promptTokens: 1, totalTokens: 2 },
});

const questionFor = (id: string): TruthQuestionDefinition => {
    const question = category.questions.find((candidate) => candidate.id === id);
    if (!question) throw new Error(`Missing tool-usage question ${id}.`);
    return question;
};

const taskFor = (question: TruthQuestionDefinition): TruthTask => ({
    id: String(question.id),
    sectionLabel: category.sectionLabel ?? category.section,
    title: question.title,
    prompt: question.prompt,
    difficulty: question.difficulty ?? 'Medium',
    category: category.id,
    questionId: String(question.id),
    grader: question.grader as TruthTask['grader'],
    ...(question.turns ? { turns: question.turns } : {}),
    ...(question.tools ? { tools: question.tools } : {}),
    ...(question.maxTurns !== undefined ? { maxTurns: question.maxTurns } : {}),
    ...(question.maxToolCalls !== undefined ? { maxToolCalls: question.maxToolCalls } : {}),
});

// Keep retry fixtures typed exactly like the expected calls without changing
// the shared grader or runner.
const call = (
    name: string,
    args: Record<string, unknown>,
    result: unknown,
): ToolUsageCallSpec => ({ name, arguments: args, result });

const callContent = (call: ToolUsageCallSpec): string => JSON.stringify({
    tool: call.name,
    arguments: call.arguments,
});

const providerFor = (
    responses: readonly string[],
    histories: BenchMessage[][],
): BenchProvider => ({
    model: 'test/model',
    generate: async () => generation('unused'),
    generateConversation: async (messages: BenchMessage[]) => {
        histories.push(messages.map((message) => ({ ...message })));
        const content = responses[histories.length - 1];
        if (content === undefined) throw new Error('The scripted provider received too many calls.');
        return generation(content);
    },
});

const runExchange = async (
    task: TruthTask,
    responses: readonly string[],
): Promise<{ result: TruthTaskResult; histories: BenchMessage[][] }> => {
    const histories: BenchMessage[][] = [];
    const results: TruthTaskResult[] = [];
    await new TruthSuiteRunner().run({
        models: [{
            id: 'model',
            label: 'Model',
            provider: providerFor(responses, histories),
        }],
        tasks: [task],
        clock: () => 0,
        callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
    });
    if (results.length !== 1) throw new Error(`Expected one result for ${task.id}; received ${results.length}.`);
    return { result: results[0] as TruthTaskResult, histories };
};

const simulationContext = (task: TruthTask): TruthToolSimulationContext => ({
    task,
    transcript: [],
    turn: 1,
});

const toolFor = (question: TruthQuestionDefinition, name: string): TruthTool => {
    const tool = question.tools?.find((candidate) => candidate.name === name);
    if (!tool || !tool.simulate) throw new Error(`Missing simulator ${name} for ${String(question.id)}.`);
    return tool;
};

const expectSimulatorError = (
    question: TruthQuestionDefinition,
    name: string,
    args: unknown,
    message: string,
): void => {
    const tool = toolFor(question, name);
    let thrown: unknown;
    try {
        tool.simulate?.(args, simulationContext(taskFor(question)));
    } catch (error) {
        thrown = error;
    }
    // Error equality checks the deterministic message without accepting a
    // different failure or a silently coerced argument.
    expect(thrown).toEqual(new Error(message));
};

describe('tool usage category content', () => {
    it('has exactly 30 unique questions and preserves both original IDs', () => {
        expect(category.questions).toHaveLength(30);
        expect(additionalToolUsageSpecs).toHaveLength(28);
        const ids = category.questions.map((question) => String(question.id));
        const prompts = category.questions.map((question) => question.prompt);
        expect(new Set(ids).size).toBe(30);
        expect(new Set(prompts).size).toBe(30);
        const expectedIds = [...ORIGINAL_IDS, ...additionalToolUsageSpecs.map((specification) => specification.id)];
        expect([...ids].sort()).toEqual([...expectedIds].sort());
    });

    it('computes every added simulation independently from literal known inputs', async () => {
        for (const specification of additionalToolUsageSpecs) {
            const question = questionFor(specification.id);
            const task = taskFor(question);
            for (const expected of specification.calls) {
                const tool = toolFor(question, expected.name);
                const actual = await tool.simulate?.(expected.arguments, simulationContext(task));
                expect(actual, `${specification.id}:${expected.name}`).toEqual(expected.result);
            }
        }
    });

    it('replays every exact tool response into the next full model history', async () => {
        for (const specification of additionalToolUsageSpecs) {
            const task = taskFor(questionFor(specification.id));
            const responses = [
                ...specification.calls.map(callContent),
                specification.finalResponse,
            ];
            const { result, histories } = await runExchange(task, responses);
            expect(result.state, specification.id).toBe('correct');
            expect(result.response, specification.id).toBe(specification.finalResponse);
            expect(result.toolTrace, specification.id).toEqual(specification.calls.map((expected, index) => ({
                turn: index + 1,
                name: expected.name,
                tool: expected.name,
                arguments: expected.arguments,
                args: expected.arguments,
                status: 'simulated',
                result: expected.result,
            })));

            // Build the complete expected transcript independently at every
            // continuation, including nested object and array tool payloads.
            const expectedHistory: BenchMessage[] = [{ role: 'user', content: withTruthAnswerProtocol(task.prompt) }];
            for (const [index, expected] of specification.calls.entries()) {
                expectedHistory.push(
                    { role: 'assistant', content: callContent(expected) },
                    {
                        role: 'user',
                        content: formatToolResultMessage(expected.name, expected.result),
                    },
                );
                expect(histories[index + 1], `${specification.id}:history-${index + 1}`)
                    .toEqual(expectedHistory);
            }
            expect(histories[specification.calls.length], specification.id).toEqual(expectedHistory);
            expectedHistory.push({ role: 'assistant', content: specification.finalResponse });
            expect(result.transcript, `${specification.id}:final-transcript`).toEqual(expectedHistory);
        }
    });

    it('rejects skipped tools and wrong final output for every added task', async () => {
        for (const specification of additionalToolUsageSpecs) {
            const task = taskFor(questionFor(specification.id));
            const skipped = await runExchange(task, [specification.finalResponse]);
            expect(skipped.result.state, `${specification.id}:skipped`).toBe('incorrect');
            expect(skipped.result.toolTrace, `${specification.id}:skipped`).toEqual([]);

            const wrongFinal = await runExchange(task, [
                ...specification.calls.map(callContent),
                'wrong final output',
            ]);
            expect(wrongFinal.result.state, `${specification.id}:final`).toBe('incorrect');
            expect(wrongFinal.result.response, `${specification.id}:final`).toBe('wrong final output');
        }
    });

    it('rejects wrong arguments even when the model retries correctly', async () => {
        const specification = additionalToolUsageSpecs.find((candidate) => candidate.id === 'tool-usage-subtract-19-7');
        if (!specification) throw new Error('Missing wrong-argument fixture.');
        const task = taskFor(questionFor(specification.id));
        const wrong = call('subtract', { a: 20, b: 7 }, { difference: 13 });
        const { result } = await runExchange(task, [
            callContent(wrong),
            ...specification.calls.map(callContent),
            specification.finalResponse,
        ]);
        expect(result.state).toBe('incorrect');
        expect(result.toolTrace).toHaveLength(2);
        expect(result.toolTrace?.[0]?.arguments).toEqual({ a: 20, b: 7 });
        expect(result.toolTrace?.[0]?.result).toEqual({ difference: 13 });

        const invalid = await runExchange(task, [
            '{"tool":"subtract","arguments":{"a":"19","b":7}}',
        ]);
        expect(invalid.result.state).toBe('incorrect');
        expect(invalid.result.gradeDetail).toBe('Tool “subtract” simulation failed: a must be a finite number.');
        expect(invalid.result.toolTrace?.[0]?.status).toBe('error');
        expect(invalid.result.toolTrace?.[0]?.error).toBe('a must be a finite number.');
    });

    it('validates malformed arguments with deterministic simulated errors', () => {
        const cases: readonly [string, string, unknown, string][] = [
            ['tool-usage-simulated-weather-lookup', 'weather', { city: 7 }, 'city must be a non-empty string.'],
            ['tool-usage-scripted-arithmetic-follow-up', 'add', { a: '3', b: 4 }, 'a must be a finite number.'],
            ['tool-usage-subtract-19-7', 'subtract', { a: 3, b: null }, 'b must be a finite number.'],
            ['tool-usage-multiply-6-7', 'multiply', {}, 'a must be a finite number.'],
            ['tool-usage-divide-84-12', 'divide', { a: 8, b: 0 }, 'b must not be zero.'],
            ['tool-usage-text-length-hello-world', 'textLength', { text: 4 }, 'text must be a string.'],
            ['tool-usage-word-count-four', 'wordCount', { text: null }, 'text must be a string.'],
            ['tool-usage-find-text-present', 'findText', { text: 'abc', needle: 4 }, 'needle must be a string.'],
            ['tool-usage-fahrenheit-freezing', 'fahrenheitToCelsius', { value: '32' }, 'value must be a finite number.'],
            ['tool-usage-celsius-25-to-fahrenheit', 'celsiusToFahrenheit', { value: Number.NaN }, 'value must be a finite number.'],
            ['tool-usage-meters-to-centimeters', 'metersToCentimeters', { value: null }, 'value must be a finite number.'],
            ['tool-usage-kilometers-to-meters', 'kilometersToMeters', {}, 'value must be a finite number.'],
            ['tool-usage-dictionary-serendipity', 'dictionaryLookup', { term: 'unknown' }, 'Unknown dictionary term “unknown”.'],
            ['tool-usage-record-ada', 'recordLookup', { id: 'nobody' }, 'Unknown record id “nobody”.'],
            ['tool-usage-array-summary', 'arraySummary', { values: [2, '4'] }, 'values must be a non-empty array of finite numbers.'],
            ['tool-usage-even-values', 'evenValues', { values: '2,4' }, 'values must be an array of finite numbers.'],
        ];
        for (const [id, name, args, message] of cases) {
            expectSimulatorError(questionFor(id), name, args, message);
        }
    });

    it('preserves the original weather and scripted arithmetic exchanges', async () => {
        const weatherTask = taskFor(questionFor(ORIGINAL_IDS[0]));
        const weather = await runExchange(weatherTask, [
            '{"tool":"weather","arguments":{"city":"Paris"}}',
            'Paris: 21 °C.',
        ]);
        expect(weather.result.state).toBe('correct');
        expect(weather.result.toolTrace?.[0]?.result).toEqual({ city: 'Paris', temperatureC: 21 });

        const arithmeticTask = taskFor(questionFor(ORIGINAL_IDS[1]));
        const arithmetic = await runExchange(arithmeticTask, [
            '{"tool":"add","arguments":{"a":3,"b":4}}',
            'intermediate',
            'The total is 7.',
        ]);
        expect(arithmetic.result.state).toBe('correct');
        expect(arithmetic.result.toolTrace?.[0]?.result).toEqual({ total: 7 });
    });
});

