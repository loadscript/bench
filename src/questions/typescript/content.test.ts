import { describe, expect, it } from 'vitest';
import { category, questions } from './index';
import { createLocalTruthCodeRuntime } from '../../truth/code-runtime';
import { gradeTruthTask } from '../../truth/grader';

type Question = (typeof questions)[number];
type Task = Parameters<typeof gradeTruthTask>[0];

const asTask = (question: Question): Task => ({
    ...question,
    id: question.id ?? question.title,
    sectionLabel: 'TypeScript',
    category: 'typescript',
    difficulty: question.difficulty ?? 'Easy',
    grader: question.grader ?? { type: 'exact', answer: question.answer },
});

const normalize = (value: string): string => value.trim().toLowerCase().replace(/\s+/g, ' ');

// Independent exact-answer spot checks supplement the metadata-driven sweep.
const independentAnswers: Record<string, string> = {
    'typescript-reduce-even-sum': '20',
    'typescript-strict-equality-matrix': '[true,false,true,false]',
    'typescript-tuple-element-type': 'string',
};

// Independent JavaScript-compatible reference implementations for the five
// legacy functional contracts. The remaining 25 tasks have exact answers.
const functionalSolutions: Record<string, string> = {
    add: 'function add(a, b) { return a + b; }',
    multiply: 'function multiply(a, b) { return a * b; }',
    reverseString: 'function reverseString(text) { return Array.from(text).reverse().join(""); }',
    countVowels: 'function countVowels(text) { return (text.toLowerCase().match(/[aeiou]/g) || []).length; }',
    isEven: 'function isEven(n) { return n % 2 === 0; }',
};

describe('TypeScript category content', () => {
    it('contains exactly 30 stable, unique questions', () => {
        expect(questions).toHaveLength(30);
        expect(category.runtime).toBe('typescript');
        for (const question of questions) {
            expect(typeof question.id).toBe('string');
        }
        expect(new Set(questions.map((question) => String(question.id))).size).toBe(30);
        expect(new Set(questions.map((question) => normalize(question.title))).size).toBe(30);
        expect(new Set(questions.map((question) => normalize(question.prompt))).size).toBe(30);
        expect(questions.filter((question) => question.grader?.type === 'coding')).toHaveLength(5);
        expect(questions.filter((question) => question.grader?.type === 'exact')).toHaveLength(25);
    });

    it('executes all five legacy functional contracts and rejects null results', async () => {
        const runtime = createLocalTruthCodeRuntime();
        const functional = questions.filter((question) => question.grader?.type === 'coding');
        expect(functional).toHaveLength(5);
        for (const question of functional) {
            if (question.grader?.type !== 'coding') throw new Error('TypeScript functional grader mismatch');
            const solution = functionalSolutions[question.grader.functionName];
            if (solution === undefined) throw new Error(`Missing reference solution for ${question.grader.functionName}`);
            const correct = await gradeTruthTask(
                asTask(question),
                `\`\`\`typescript\n${solution}\n\`\`\``,
                runtime,
            );
            expect(correct.status).toBe('correct');
            const incorrect = await gradeTruthTask(
                asTask(question),
                `\`\`\`typescript\nfunction ${question.grader.functionName}() { return null; }\n\`\`\``,
                runtime,
            );
            expect(incorrect.status).toBe('incorrect');
        }
    });

    it('grades every known-answer type and behavior task exactly', async () => {
        const knownAnswers = questions.filter((question) => question.grader?.type === 'exact');
        expect(knownAnswers).toHaveLength(25);
        for (const question of knownAnswers) {
            expect(question.execution).toBe('plugin');
            if (question.grader?.type !== 'exact') throw new Error('TypeScript known-answer grader mismatch');
            expect(typeof question.answer).toBe('string');
            const answer = independentAnswers[String(question.id)] ?? (question.answer as string);
            const correct = await gradeTruthTask(asTask(question), answer);
            expect(correct.status).toBe('correct');
            const incorrect = await gradeTruthTask(asTask(question), `${answer} EXTRA`);
            expect(incorrect.status).toBe('incorrect');
        }
    });
});
