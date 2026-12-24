import { describe, expect, it } from 'vitest';
import { gradeTruthTask } from '../../truth/grader';
import { validateTruthTaskCollection } from '../../truth/validate-core';
import type {
    TruthQuestionDefinition,
    TruthTask,
} from '../../truth/types';
import { category, questions } from './index';

// Normalize only the local plugin; importing discovery would eagerly load all
// concurrently edited categories and is intentionally avoided in this test.
const toTask = (question: TruthQuestionDefinition): TruthTask => {
    if (typeof question.id !== 'string' || !question.id) {
        throw new Error(`Missing local English question ID for ${question.title}`);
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

describe('English content plugin', () => {
    it('exports 30 unique, diverse questions and preserves legacy IDs', () => {
        expect(questions).toHaveLength(30);
        expect(new Set(questions.map((question) => question.id)).size).toBe(30);
        expect(questions.map((question) => typeof question.id)).toEqual(Array(30).fill('string'));
        expect(questions.map((question) => String(question.id).startsWith('english-'))).toEqual(Array(30).fill(true));
        expect(new Set(questions.map((question) => question.title)).size).toBe(30);
        expect(new Set(questions.map((question) => question.prompt)).size).toBe(30);
        expect(questions.slice(0, 4).map((question) => question.id)).toEqual([
            'english-meticulous-spelling',
            'english-correct-possessive-pronoun',
            'english-writing-section',
            'english-conjunctive-adverb',
        ]);
    });

    it('passes the generic structural validator for the local collection', () => {
        expect(validateTruthTaskCollection(entries.map(({ task }) => task))).toEqual({
            valid: true,
            errors: [],
        });
    });

    it('grades every expected answer and rejects a wrong answer through the real grader', async () => {
        const correct = await Promise.all(entries.map(({ question, task }) =>
            gradeTruthTask(task, expectedResponse(question)),
        ));
        expect(correct.map((result) => result.status)).toEqual(questions.map(() => 'correct'));

        const incorrect = await Promise.all(entries.map(({ task }) =>
            gradeTruthTask(task, '__wrong_answer__'),
        ));
        expect(incorrect.map((result) => result.status)).toEqual(questions.map(() => 'incorrect'));
    });

    it('keeps the comma-splice correction unambiguous', () => {
        const question = questions.find((candidate) => candidate.id === 'english-comma-splice-correction');
        if (!question) throw new Error('Missing comma-splice correction question');
        expect(question.prompt).toBe(
            'Which sentence correctly joins the two independent clauses without a comma splice?\n\n'
            + 'A. I finished the draft, I sent it.\n'
            + 'B. I finished the draft; I sent it.\n'
            + 'C. I finished the draft I sent it.\n'
            + 'D. I finished the draft and, I sent it.\n\n'
            + 'Reply with only A, B, C, or D.',
        );
        expect(question.grader).toEqual({ type: 'exact', answer: 'B', caseSensitive: false, normalize: 'trim' });
    });
});
