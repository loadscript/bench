import { describe, expect, it } from 'vitest';
import { gradeTruthTask } from '../../truth/grader';
import { validateTruthTaskCollection } from '../../truth/validate-core';
import type {
    TruthGradingContext,
    TruthQuestionDefinition,
    TruthTask,
    TruthToolTraceEntry,
} from '../../truth/types';
import { category, questions } from './index';

// Build tasks locally instead of importing discovery, whose eager glob loads
// every category while other workers are editing the global default suite.
const toTask = (question: TruthQuestionDefinition): TruthTask => {
    if (typeof question.id !== 'string' || !question.id) {
        throw new Error(`Missing local Coding question ID for ${question.title}`);
    }
    if (!question.grader) throw new Error(`Missing grader for ${question.id}`);
    return {
        id: question.id,
        sectionLabel: category.section,
        title: question.title,
        prompt: question.prompt,
        difficulty: question.difficulty ?? 'Medium',
        category: category.id,
        grader: typeof question.grader === 'function'
            ? { type: 'custom', grade: question.grader }
            : question.grader,
    };
};

const entries = questions.map((question) => ({ question, task: toTask(question) }));
const expectedResponse = (question: TruthQuestionDefinition): string => {
    if (question.answer === undefined) throw new Error(`Missing expected answer for ${question.id}`);
    return String(question.answer);
};

// The original tool question is multi-turn; supply its exact simulated trace
// so the real custom grader can verify both the trace and final response.
const toolTraceFor = (question: TruthQuestionDefinition): readonly TruthToolTraceEntry[] =>
    question.id === 'coding-tool-add'
        ? [{
              turn: 1,
              name: 'calculator',
              arguments: { a: 19, b: 23 },
              result: { value: 42 },
              status: 'simulated' as const,
          }]
        : [];

const contextFor = (
    task: TruthTask,
    response: string,
    toolTrace: readonly TruthToolTraceEntry[],
): TruthGradingContext => ({
    task,
    response,
    finalResponse: response,
    transcript: [
        { role: 'user', content: task.prompt },
        { role: 'assistant', content: response },
    ],
    toolTrace,
    toolCalls: toolTrace,
    turns: [],
});

const grade = (question: TruthQuestionDefinition, task: TruthTask, response: string) =>
    gradeTruthTask(
        task,
        response,
        undefined,
        contextFor(task, response, toolTraceFor(question)),
    );

describe('Coding content plugin', () => {
    it('exports 30 unique, diverse questions and preserves legacy IDs and tool behavior', () => {
        expect(questions).toHaveLength(30);
        expect(new Set(questions.map((question) => question.id)).size).toBe(30);
        expect(questions.map((question) => typeof question.id)).toEqual(Array(30).fill('string'));
        expect(questions.map((question) => String(question.id).startsWith('coding-'))).toEqual(Array(30).fill(true));
        expect(new Set(questions.map((question) => question.title)).size).toBe(30);
        expect(new Set(questions.map((question) => question.prompt)).size).toBe(30);
        expect(questions.slice(0, 2).map((question) => question.id)).toEqual([
            'coding-tool-add',
            'coding-design-review',
        ]);
        expect(questions[0]?.maxTurns).toBe(4);
        expect(questions[0]?.tools?.map((tool) => tool.name)).toEqual(['calculator']);
    });

    it('passes the generic structural validator for the local collection', () => {
        expect(validateTruthTaskCollection(entries.map(({ task }) => task))).toEqual({
            valid: true,
            errors: [],
        });
    });

    it('grades every expected answer and rejects a wrong answer through the real grader', async () => {
        const correct = await Promise.all(entries.map(({ question, task }) =>
            grade(question, task, expectedResponse(question)),
        ));
        expect(correct.map((result) => result.status)).toEqual(questions.map(() => 'correct'));

        const incorrect = await Promise.all(entries.map(({ question, task }) =>
            grade(question, task, '__wrong_answer__'),
        ));
        expect(incorrect.map((result) => result.status)).toEqual(questions.map(() => 'incorrect'));
    });
});
