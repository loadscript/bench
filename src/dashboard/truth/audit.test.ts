// dashboard/truth/audit.test.ts — complete deterministic audit serialization.
import { describe, expect, it } from 'vitest';
import type { BenchGeneration, BenchProvider } from '../../core/types';
import { createTruthSuiteFromPlugins } from '../../truth/discovery';
import { TruthSuiteRunner, type TruthTaskResult } from '../../truth/runner';
import { withTruthAnswerProtocol } from '../../truth/answer';
import { TRUTH_SUITE, TRUTH_TASKS } from '../../truth/tasks';
import type {
    TruthGradeFunction,
    TruthSuiteMetadata,
    TruthTask,
    TruthToolTraceEntry,
} from '../../truth/types';
import { serializeTruthAudit, TRUTH_AUDIT_SCHEMA_VERSION } from './audit';

const oneShotTask: TruthTask = {
    id: 'math-one-shot',
    sectionLabel: 'Math · AIME-style',
    title: 'One-shot answer',
    prompt: 'Return four.',
    difficulty: 'Easy',
    category: 'math',
    questionId: 'math-one-shot',
    ordinal: 1,
    grader: { type: 'math', answer: 4 },
};

const oneShotResult: TruthTaskResult = {
    modelId: 'alpha',
    taskId: 'math-one-shot',
    state: 'correct',
    response: '\\boxed{4}',
    reasoning: 'Four is the requested integer.',
    gradeDetail: 'The final boxed integer 4 matches.',
    completionTokens: 3,
    promptTokens: 4,
    totalTokens: 7,
    tokenSource: 'provider',
    durationMs: 125,
    finishReason: 'stop',
    transcript: [
        { role: 'user', content: 'Return four.' },
        { role: 'assistant', content: '\\boxed{4}' },
    ],
    turns: [],
    turnDurationsMs: [],
    toolTrace: [],
    toolCalls: [],
};

const oneShotSuite: TruthSuiteMetadata = {
    name: 'Agentic Benchmark',
    taskCount: 1,
    questionCount: 1,
    tasks: [oneShotTask],
    categories: [{
        id: 'math',
        category: 'math',
        title: 'Math',
        section: 'AIME-style',
        sectionLabel: 'Math · AIME-style',
        order: 1,
        sourceLabel: 'AIME-style',
        sourcePath: '../questions/math/index.ts',
        count: 1,
        description: 'Math plugin questions.',
    }],
    provenance: 'synthetic provenance',
    officialTruth200: false,
    liveCodeBenchCompatible: false,
    comparableScores: false,
};

describe('Truth audit JSON', () => {
    it('exports a complete one-shot source, execution, and verification document', () => {
        const audit = JSON.parse(serializeTruthAudit({
            task: oneShotTask,
            modelId: 'alpha',
            modelLabel: 'Alpha',
            state: 'correct',
            result: oneShotResult,
            suite: oneShotSuite,
        }));

        expect(audit).toEqual({
            schemaVersion: TRUTH_AUDIT_SCHEMA_VERSION,
            benchmark: 'Agentic Benchmark',
            suite: {
                name: 'Agentic Benchmark',
                taskCount: 1,
                questionCount: 1,
                provenance: 'synthetic provenance',
                categories: oneShotSuite.categories,
                officialTruth200: false,
                liveCodeBenchCompatible: false,
                comparableScores: false,
            },
            model: { id: 'alpha', label: 'Alpha' },
            question: {
                ...oneShotTask,
                source: { pluginPath: '../questions/math/index.ts' },
            },
            result: oneShotResult,
            verification: {
                state: 'correct',
                gradeDetail: 'The final boxed integer 4 matches.',
                expectedAnswers: 4,
            },
        });
        expect(audit.suite.tasks).toBeUndefined();
    });

    it('retains every scripted turn, tool simulation, trace alias, and coding expectation', () => {
        const simulate = (args: unknown): unknown => {
            const value = args as { a: number; b: number };
            return { total: value.a + value.b };
        };
        const task: TruthTask = {
            id: 'tool-multi-turn',
            sectionLabel: 'Tool Usage · Simulated tools',
            title: 'Multi-turn tool answer',
            prompt: 'Add two and three.',
            difficulty: 'Medium',
            category: 'tool-usage',
            questionId: 'tool-multi-turn',
            ordinal: 2,
            maxTurns: 5,
            maxToolCalls: 2,
            multiTurn: true,
            turns: [{
                content: 'Follow up',
                maxToolCalls: 2,
                tools: [{ name: 'lookup', result: { city: 'Paris' } }],
            }],
            tools: [{ name: 'add', description: 'Adds two integers', simulate }],
            grader: {
                type: 'coding',
                functionName: 'add',
                language: 'javascript',
                tests: [
                    { name: 'sums', args: [2, 3], expected: 5 },
                    { name: 'cancels', args: [-1, 1], expected: 0 },
                ],
            },
        };
        const call = '{"tool":"add","arguments":{"a":2,"b":3}}';
        const toolResult = '{"tool":"add","result":{"total":5}}';
        const sharedToolCall: TruthToolTraceEntry = {
            turn: 1,
            name: 'add',
            tool: 'add',
            arguments: { a: 2, b: 3 },
            args: { a: 2, b: 3 },
            result: { total: 5 },
            status: 'simulated',
        };
        const result = {
            modelId: 'beta',
            taskId: 'tool-multi-turn',
            state: 'correct',
            response: 'done',
            reasoning: 'finished',
            gradeDetail: 'All 2 grader-only functional test(s) passed for add.',
            gradingDetail: { summary: 'coding tests passed' },
            verification: { customDetail: { checks: 2 } },
            completionTokens: 7,
            promptTokens: 10,
            totalTokens: 17,
            tokenSource: 'provider',
            durationMs: 125,
            finishReason: 'stop',
            transcript: [
                { role: 'user', content: task.prompt },
                { role: 'assistant', content: call },
                { role: 'user', content: toolResult },
                { role: 'assistant', content: 'intermediate' },
                { role: 'user', content: 'Follow up' },
                { role: 'assistant', content: 'done' },
            ],
            turns: [
                {
                    turn: 1,
                    durationMs: 40,
                    response: call,
                    completionTokens: 2,
                    promptTokens: 4,
                    finishReason: 'stop',
                    toolName: 'add',
                },
                {
                    turn: 2,
                    durationMs: 85,
                    response: 'done',
                    reasoning: 'finished',
                    completionTokens: 5,
                    promptTokens: 6,
                    finishReason: 'stop',
                },
            ],
            turnDurationsMs: [40, 85],
            toolTrace: [sharedToolCall],
            toolCalls: [sharedToolCall],
        } as TruthTaskResult;
        const suite = {
            ...oneShotSuite,
            taskCount: 1,
            questionCount: 1,
            tasks: [task],
            categories: [{
                ...oneShotSuite.categories[0]!,
                id: 'tool-usage',
                category: 'tool-usage',
                title: 'Tool Usage',
                section: 'Simulated tools',
                sectionLabel: 'Tool Usage · Simulated tools',
                sourcePath: '../questions/tool-usage/index.ts',
            }],
        } as TruthSuiteMetadata;

        const audit = JSON.parse(serializeTruthAudit({
            task,
            modelLabel: 'Beta',
            state: 'correct',
            result,
            suite,
        }));

        expect(audit.model).toEqual({ id: 'beta', label: 'Beta' });
        expect(audit.question.source).toEqual({ pluginPath: '../questions/tool-usage/index.ts' });
        expect(audit.question.turns).toEqual(task.turns);
        expect(audit.question.grader).toEqual(task.grader);
        expect(audit.question.tools).toEqual([{
            name: 'add',
            description: 'Adds two integers',
            simulate: Function.prototype.toString.call(simulate),
        }]);
        expect(audit.result).toEqual(result);
        expect(audit.result.toolTrace).toEqual([sharedToolCall]);
        expect(audit.result.toolCalls).toEqual([sharedToolCall]);
        expect(audit.verification).toEqual({
            customDetail: { checks: 2 },
            state: 'correct',
            gradeDetail: 'All 2 grader-only functional test(s) passed for add.',
            gradingDetail: { summary: 'coding tests passed' },
            expectedAnswers: [5, 0],
        });
    });

    it('serializes custom callbacks and defensive scalar/cycle sentinels exactly', () => {
        const grade: TruthGradeFunction = function grade(context) {
            return { status: 'correct', detail: `custom:${context.response}` };
        };
        const task: TruthTask = {
            id: 'custom-cycle',
            sectionLabel: 'Custom',
            title: 'Custom grader',
            prompt: 'Return yes.',
            difficulty: 'Easy',
            category: 'custom',
            grader: { type: 'custom', grade },
        };
        const shared = { value: 1 };
        const cyclic: Record<string, unknown> = {
            shared,
            repeatedAlias: shared,
            missing: undefined,
            notNumber: Number.NaN,
            infinite: Number.POSITIVE_INFINITY,
            big: BigInt(1),
            symbol: Symbol('audit'),
        };
        cyclic.self = cyclic;
        const result = {
            ...oneShotResult,
            taskId: task.id,
            state: 'incorrect',
            gradeDetail: 'custom grader detail',
            extra: cyclic,
        } as TruthTaskResult;

        const audit = JSON.parse(serializeTruthAudit({
            task,
            modelLabel: 'Alpha',
            state: 'incorrect',
            result,
        }));

        expect(audit.question.grader.grade).toBe(Function.prototype.toString.call(grade));
        expect(audit.verification).toEqual({
            state: 'incorrect',
            gradeDetail: 'custom grader detail',
        });
        expect(audit.result.extra).toEqual({
            shared: { value: 1 },
            repeatedAlias: { value: 1 },
            missing: '[undefined]',
            notNumber: '[NaN]',
            infinite: '[Infinity]',
            big: '[bigint: 1]',
            symbol: '[symbol: Symbol(audit)]',
            self: '[Circular]',
        });
        expect(audit.suite).toEqual({ name: 'Agentic Benchmark' });
    });

    it('retains a raw answer shorthand beside a custom grader callback', () => {
        const grade: TruthGradeFunction = (context) => ({
            status: context.response === 'yes' ? 'correct' : 'incorrect',
            detail: 'custom shorthand grader',
        });
        const suite = createTruthSuiteFromPlugins([{
            id: 'custom',
            title: 'Custom',
            section: 'Custom',
            order: 1,
            questions: [{
                id: 'custom-shorthand',
                title: 'Custom shorthand',
                prompt: 'Return yes.',
                answer: 'yes',
                grader: grade,
            }],
        }]);
        const task = suite.tasks[0]!;
        const result: TruthTaskResult = {
            ...oneShotResult,
            taskId: task.id,
            response: 'yes',
            gradeDetail: 'custom shorthand grader',
        };
        const audit = JSON.parse(serializeTruthAudit({
            task,
            modelLabel: 'Alpha',
            state: 'correct',
            result,
            suite,
        }));

        expect(audit.question.grader.expectedAnswers).toBe('yes');
        expect(audit.question.grader.grade).toBe(Function.prototype.toString.call(grade));
        expect(audit.verification.expectedAnswers).toBe('yes');
    });

    it('exports an actual discovered multi-turn tool result for an external verifier', async () => {
        const task = TRUTH_TASKS.find((candidate) => candidate.id === 'tool-usage-simulated-weather-lookup');
        if (!task) throw new Error('Missing discovered weather task');
        const generation = (content: string, completionTokens: number, promptTokens: number): BenchGeneration => ({
            content,
            finishReason: 'stop',
            usage: { completionTokens, promptTokens, totalTokens: completionTokens + promptTokens },
        });
        const call = '{"tool":"weather","arguments":{"city":"Paris"}}';
        let conversationCalls = 0;
        const provider: BenchProvider = {
            model: 'audit/model',
            generate: async () => generation('unused', 1, 1),
            generateConversation: async () => {
                conversationCalls += 1;
                return conversationCalls === 1
                    ? generation(call, 2, 3)
                    : generation('Paris: 21 °C.', 4, 5);
            },
        };
        const results: TruthTaskResult[] = [];
        await new TruthSuiteRunner().run({
            models: [{ id: 'audit-model', label: 'Audit model', provider }],
            tasks: [task],
            clock: () => 0,
            callbacks: { onTaskComplete: (_modelId, result) => results.push(result) },
        });
        expect(results).toHaveLength(1);
        const result = results[0]!;
        const audit = JSON.parse(serializeTruthAudit({
            task,
            modelId: 'audit-model',
            modelLabel: 'Audit model',
            state: result.state,
            result,
            suite: TRUTH_SUITE,
        }));

        expect(audit.suite.taskCount).toBe(410);
        expect(audit.question.source).toEqual({ pluginPath: '../questions/tool-usage/index.ts' });
        expect(audit.result.transcript).toEqual([
            { role: 'user', content: withTruthAnswerProtocol(task.prompt) },
            { role: 'assistant', content: call },
            {
                role: 'user',
                content: '{"tool":"weather","result":{"city":"Paris","temperatureC":21}}',
            },
            { role: 'assistant', content: 'Paris: 21 °C.' },
        ]);
        expect(audit.result.toolTrace).toEqual([{
            turn: 1,
            name: 'weather',
            tool: 'weather',
            arguments: { city: 'Paris' },
            args: { city: 'Paris' },
            status: 'simulated',
            result: { city: 'Paris', temperatureC: 21 },
        }]);
        expect(audit.result.toolCalls).toEqual(audit.result.toolTrace);
        expect(audit.result.turnDurationsMs).toEqual([0, 0]);
        expect(audit.result.promptTokens).toBe(8);
        expect(audit.result.completionTokens).toBe(6);
        expect(audit.result.totalTokens).toBe(14);
        expect(audit.verification).toEqual({
            state: 'correct',
            gradeDetail: 'Verified 1 exact simulated tool call(s) and the final response.',
            expectedAnswers: {
                finalResponse: 'Paris: 21 °C.',
                toolCalls: [{
                    name: 'weather',
                    arguments: { city: 'Paris' },
                    result: { city: 'Paris', temperatureC: 21 },
                }],
            },
        });
        const grader = task.grader as { type: 'custom'; grade: TruthGradeFunction };
        expect(audit.question.grader.grade).toBe(Function.prototype.toString.call(grader.grade));
        const tool = task.tools?.[0];
        if (!tool?.simulate) throw new Error('Missing weather simulator');
        expect(audit.question.tools[0].simulate).toBe(Function.prototype.toString.call(tool.simulate));
    });
});
