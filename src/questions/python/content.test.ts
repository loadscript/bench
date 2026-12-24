import { describe, expect, it } from 'vitest';
import { category, questions } from './index';
import { gradeTruthTask } from '../../truth/grader';

type Question = (typeof questions)[number];
type Task = Parameters<typeof gradeTruthTask>[0];

const asTask = (question: Question): Task => ({
    ...question,
    id: question.id ?? question.title,
    sectionLabel: 'Python',
    category: 'python',
    difficulty: question.difficulty ?? 'Easy',
    grader: question.grader ?? { type: 'exact', answer: question.answer },
});

const normalize = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, ' ');

const questionById = (id: string): Question => {
    const question = questions.find((candidate) => candidate.id === id);
    if (!question) throw new Error(`Missing Python question ${id}`);
    return question;
};

// Independent spot checks keep the grader tests from relying only on the
// production answer metadata for representative slicing, scope, and errors.
const independentAnswers: Record<string, string> = {
    'python-slice-step': '[1, 3, 5]',
    'python-mutable-default': 'True [1, 2]',
    'python-exception-finally': 'zero\ndone',
};

describe('Python category content', () => {
    it('contains exactly 30 stable, unique questions', () => {
        expect(questions).toHaveLength(30);
        expect(category.runtime).toBe('none');
        for (const question of questions) {
            expect(typeof question.id).toBe('string');
        }
        expect(new Set(questions.map((question) => String(question.id))).size).toBe(30);
        expect(new Set(questions.map((question) => normalize(question.title))).size).toBe(30);
        expect(new Set(questions.map((question) => normalize(question.prompt))).size).toBe(30);
    });

    it('grades every exact known answer and rejects a wrong answer', async () => {
        let graded = 0;
        for (const question of questions) {
            expect(question.grader?.type).toBe('exact');
            expect(question.execution).toBe('plugin');
            if (question.grader?.type !== 'exact') throw new Error('Python question must use exact grading');
            expect(typeof question.answer).toBe('string');
            const answer = independentAnswers[String(question.id)] ?? (question.answer as string);
            const correct = await gradeTruthTask(asTask(question), answer);
            expect(correct.status).toBe('correct');
            if (answer.includes('\n')) {
                const escapedAnswer = answer.replace(/\n/g, '\\n');
                expect((await gradeTruthTask(asTask(question), escapedAnswer)).status).toBe('correct');
            }
            const incorrect = await gradeTruthTask(asTask(question), `${answer} EXTRA`);
            expect(incorrect.status).toBe('incorrect');
            graded += 1;
        }
        expect(graded).toBe(30);
    });

    it('accepts actual and escaped multiline output while preserving exact lines', async () => {
        const task = asTask(questionById('python-exception-finally'));
        for (const response of ['zero\ndone', 'zero\\ndone']) {
            expect((await gradeTruthTask(task, response)).status).toBe('correct');
        }
        expect((await gradeTruthTask(task, 'done\\nzero')).status).toBe('incorrect');
        expect((await gradeTruthTask(task, 'zero\\nfinished')).status).toBe('incorrect');
        expect((await gradeTruthTask(task, 'zero\\n done')).status).toBe('incorrect');
        const strictTask: Task = {
            ...task,
            grader: { type: 'exact', answer: 'zero\ndone', normalize: 'trim' },
        };
        expect((await gradeTruthTask(strictTask, 'zero\\ndone')).status).toBe('incorrect');
    });
});
