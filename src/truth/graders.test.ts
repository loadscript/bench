import { describe, expect, it } from 'vitest';
import {
    extractLastBoxedInteger,
    gradeMathResponse,
} from './math-grader';
import { extractScienceAnswer, gradeScienceResponse } from './science-grader';
import { extractLastCodeBlock, createLocalTruthCodeRuntime } from './code-runtime';
import { gradeTruthTask } from './grader';
import { TRUTH_TASKS } from './tasks';
import type { TruthCodeRuntime } from './types';

const mathTask = TRUTH_TASKS[0];
const scienceTask = TRUTH_TASKS.find((task) => task.category === 'science');
const codingTask = TRUTH_TASKS.find((task) => task.category === 'javascript' && task.grader.type === 'coding');

if (!mathTask || !scienceTask || !codingTask) throw new Error('Missing focused task fixtures');
if (scienceTask.grader.type !== 'science') throw new Error('Science grader mismatch');

describe('math and science response parsing', () => {
    it('uses the last balanced boxed integer and compares exactly', () => {
        expect(extractLastBoxedInteger('first \\boxed{4}; final \\boxed{ -7 }')).toEqual({ value: -7, raw: '-7' });
        expect(gradeMathResponse('\\boxed{12} then \\boxed{13}', { type: 'math', answer: 13 })).toEqual({
            status: 'correct',
            detail: 'The final boxed integer 13 matches.',
        });
        expect(gradeMathResponse('\\boxed{12.5}', { type: 'math', answer: 12 })).toEqual({
            status: 'incorrect',
            detail: 'The final boxed value “12.5” is not an integer.',
        });
        expect(gradeMathResponse('\\boxed{4} then \\boxed{nope}', { type: 'math', answer: 4 }).status).toBe('incorrect');
        expect(gradeMathResponse('\\boxed{4} then \\boxed', { type: 'math', answer: 4 }).status).toBe('incorrect');
        expect(gradeMathResponse('\\boxed{4}', { type: 'math', answer: 5 }).status).toBe('incorrect');
        expect(gradeMathResponse(' 4\n', { type: 'math', answer: 4 })).toEqual({
            status: 'correct',
            detail: 'The final integer 4 matches.',
        });
        expect(gradeMathResponse('5', { type: 'math', answer: 4 }).status).toBe('incorrect');
        expect(gradeMathResponse('The answer is 4', { type: 'math', answer: 4 }).status).toBe('incorrect');
    });

    it('extracts the last science answer marker and rejects malformed output', () => {
        expect(extractScienceAnswer('Answer: A\nmore\nAnswer: d')).toBe('D');
        expect(extractScienceAnswer('**Answer: B**')).toBe('B');
        expect(extractScienceAnswer('answer: **c**  \n')).toBe('C');
        expect(extractScienceAnswer('**answer: d**')).toBe('D');
        expect(extractScienceAnswer('Answer: AB')).toBeUndefined();
        expect(extractScienceAnswer('Answer: A1')).toBeUndefined();
        expect(extractScienceAnswer('Answer: A_')).toBeUndefined();
        expect(extractScienceAnswer('Answer: A\ntrailing prose')).toBeUndefined();
        expect(extractScienceAnswer('NotAnswer: A')).toBeUndefined();
        expect(extractScienceAnswer('**Answer: A')).toBeUndefined();
        expect(extractScienceAnswer('Answer: C\nAnswer: Z')).toBeUndefined();
        expect(extractScienceAnswer('no marker')).toBeUndefined();
        const syntheticGrader = { type: 'science', answer: 'C', choices: ['a', 'b', 'c', 'd'] } as const;
        expect(gradeScienceResponse('Answer: A\nAnswer: C', syntheticGrader)).toEqual({
            status: 'correct',
            detail: 'Answer: C matches the expected choice (c).',
        });
        expect(gradeScienceResponse('Answer: A', syntheticGrader)).toEqual({
            status: 'incorrect',
            detail: 'Expected Answer: C (c), but found Answer: A.',
        });
        expect(gradeScienceResponse('Answer: Z', scienceTask.grader)).toEqual({
            status: 'incorrect',
            detail: 'No final Answer: A|B|C|D marker was found.',
        });
    });
});

describe('coding extraction and executable grading', () => {
    it('extracts only the final fenced JS or TS block', () => {
        const response = [
            '```python',
            'print(1)',
            '```',
            '```javascript',
            'function add(a, b) { return a + b; }',
            '```',
            '```ts',
            'function add(a, b) { return a + b; }',
            '```',
        ].join('\n');
        expect(extractLastCodeBlock(response)).toBe('function add(a, b) { return a + b; }\n');
        expect(extractLastCodeBlock('```python\nprint(1)\n```')).toBeUndefined();
        expect(extractLastCodeBlock('function add() {}')).toBeUndefined();
        expect(extractLastCodeBlock('```js\nfunction add() {}\n```\n```js\nunclosed')).toBeUndefined();
    });

    it('runs all functional tests with an injected real JavaScript runtime', async () => {
        if (codingTask.grader.type !== 'coding') throw new Error('Coding grader mismatch');
        const source = codingTask.grader.functionName === 'add'
            ? 'function add(a, b) { return a + b; }'
            : 'function add(a, b) { return a + b; }';
        const response = `\`\`\`javascript\n${source}\n\`\`\``;
        const correct = await gradeTruthTask(codingTask, response, createLocalTruthCodeRuntime());
        expect(correct.status).toBe('correct');
        expect(correct.detail).toBe('All 3 grader-only functional test(s) passed for add.');

        const incorrect = await gradeTruthTask(
            codingTask,
            '```javascript\nfunction add(a, b) { return a - b; }\n```',
            createLocalTruthCodeRuntime(),
        );
        expect(incorrect).toEqual({
            status: 'incorrect',
            detail: 'positive: Expected 5.; negative: Expected 6.',
        });
    });

    it('reports exceptions, missing functions, and incomplete test execution', async () => {
        if (codingTask.grader.type !== 'coding') throw new Error('Coding grader mismatch');
        const throwing = await gradeTruthTask(
            codingTask,
            '```js\nfunction add() { throw new Error("boom"); }\n```',
            createLocalTruthCodeRuntime(),
        );
        expect(throwing).toEqual({
            status: 'incorrect',
            detail: 'positive: boom; negative: boom; zero: boom',
        });

        const missing = await gradeTruthTask(
            codingTask,
            '```js\nconst somethingElse = 1;\n```',
            createLocalTruthCodeRuntime(),
        );
        expect(missing).toEqual({
            status: 'incorrect',
            detail: 'Function add was not defined.; The named function was not found.; Only 0 of 3 tests ran.',
        });

        const unfenced = await gradeTruthTask(
            codingTask,
            'function add(a, b) { return a + b; }',
            createLocalTruthCodeRuntime(),
        );
        expect(unfenced).toEqual({
            status: 'correct',
            detail: 'All 3 grader-only functional test(s) passed for add.',
        });
        const prose = await gradeTruthTask(
            codingTask,
            'Here is the function: function add(a, b) { return a + b; }',
            createLocalTruthCodeRuntime(),
        );
        expect(prose.status).toBe('incorrect');
    });

    it('does not turn runtime failures or partial results into passes', async () => {
        if (codingTask.grader.type !== 'coding') throw new Error('Coding grader mismatch');
        const runtime: TruthCodeRuntime = {
            execute: async () => ({ functionFound: true, results: [], error: 'stopped early' }),
        };
        const result = await gradeTruthTask(codingTask, '```js\nfunction add(a, b) { return a + b; }\n```', runtime);
        expect(result).toEqual({
            status: 'incorrect',
            detail: 'stopped early; Only 0 of 3 tests ran.',
        });
        const bareResult = await gradeTruthTask(
            codingTask,
            '```js\nfunction add(a, b) { return a + b; }\n```',
            async () => ({ functionFound: true, results: [], error: 'bare executor' }),
        );
        expect(bareResult).toEqual({
            status: 'incorrect',
            detail: 'bare executor; Only 0 of 3 tests ran.',
        });
    });

    it('keeps non-coding grading independent of the code runtime', async () => {
        const runtime: TruthCodeRuntime = {
            execute: async () => { throw new Error('must not execute'); },
        };
        const result = await gradeTruthTask(mathTask, '\\boxed{708}', runtime);
        expect(result.status).toBe('correct');
    });
});
