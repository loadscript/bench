import { describe, expect, it } from 'vitest';
import { CODING_TASK_SPECS } from './coding-data';
import { createLocalTruthCodeRuntime } from './code-runtime';
import { gradeTruthTask } from './grader';
import { TRUTH_SUITE, TRUTH_TASKS } from './tasks';
import { TRUTH_CATEGORY_METADATA } from './metadata';
import { validateTruthTasks } from './validate';
import type { TruthTask } from './types';
import * as truthApi from './index';
import * as benchApi from '../index';

// Independently transcribed answer keys guard against a task and its grader
// being changed together. These are expectations, not values read from specs.
const MATH_EXPECTED_ANSWERS = [
    708, 352, 37, 120, 0, 329, 32, 32, 125, 15,
    18, 90, 59, 24, 45, 47, 1267, 27, 22, 60,
    504, 210, 1260, 56, 21, 24, 66, 128, 280, 27216,
    486, 88, 180, 15, 1331, 29, 48, 100, 154, 144,
    121, 96, 465, 11, 7, 7, 110, 1023, 10, 120,
] as const;

// The three clarity corrections add edge cases without adding tasks or
// changing the coding category/difficulty bands.
const CODING_TEST_COUNTS: Readonly<Record<number, number>> = { 53: 4, 60: 4, 67: 5 };

const SCIENCE_EXPECTED_ANSWERS = [
    ['A', 'Electron'], ['C', 'Newton'], ['B', '3 × 10^8 m/s'], ['A', 'It is acidic'], ['D', '0 °C'],
    ['A', '4 A'], ['A', '½mv²'], ['A', 'Momentum'], ['B', 'c = fλ'], ['B', 'Ohm'],
    ['D', 'Thymine'], ['B', 'Mitochondrion'], ['C', 'Carbon dioxide'], ['B', 'Hemoglobin'], ['D', 'Two genetically similar daughter cells'],
    ['D', 'It lowers activation energy'], ['C', 'DNA and protein'], ['B', 'Heart'], ['C', 'To provide immune memory against a pathogen'], ['B', 'An electrical signal'],
    ['C', 'Crust'], ['D', 'Mars'], ['C', 'New moon'], ['D', 'Distance'], ['C', 'Evaporation'],
    ['D', 'Nitrogen'], ['D', 'Earthquakes'], ['A', 'Earth'], ['D', 'Distance'], ['B', '9.8'],
    ['A', 'Vacuum'], ['D', 'Its speed changes, and its direction bends unless it strikes the interface normally.'], ['C', 'Fixed shape and volume'], ['A', 'Conduction'], ['B', 'Ampere'],
    ['D', 'Opposes current flow'], ['A', 'North and south'], ['D', 'Salt and water'], ['C', 'It is recovered unchanged'], ['B', 'Inertia'],
    ['A', 'Buoyant force'], ['A', 'Area'], ['C', 'Hertz'], ['B', 'Radio waves'], ['A', 'Solar photovoltaic'],
    ['C', 'Carbon dioxide'], ['A', 'Variety of life at multiple levels'], ['C', 'Water'], ['B', 'Oxygen'], ['B', 'A stable internal condition'],
] as const;

// Structural checks pin the public corpus contract rather than merely checking
// that a large array happens to exist.
describe('original 200 task corpus', () => {
    it('has stable sequential IDs and exactly 50 tasks in each ordered range', () => {
        expect(TRUTH_TASKS).toHaveLength(200);
        expect(TRUTH_TASKS.map((task) => task.id)).toEqual(
            Array.from({ length: 200 }, (_, index) => index + 1),
        );
        for (const [category, startId] of [['math', 1], ['coding', 51], ['science', 101], ['instruction', 151]] as const) {
            const tasks = TRUTH_TASKS.filter((task) => task.category === category);
            expect(tasks).toHaveLength(50);
            expect(tasks.map((task) => task.id)).toEqual(
                Array.from({ length: 50 }, (_, index) => startId + index),
            );
        }
        expect(TRUTH_CATEGORY_METADATA.map((entry) => ({
            category: entry.category,
            startId: entry.startId,
            endId: entry.endId,
            count: entry.count,
        }))).toEqual([
            { category: 'math', startId: 1, endId: 50, count: 50 },
            { category: 'coding', startId: 51, endId: 100, count: 50 },
            { category: 'science', startId: 101, endId: 150, count: 50 },
            { category: 'instruction', startId: 151, endId: 200, count: 50 },
        ]);
    });

    it('pins the 12 Easy, 15 Medium, and 23 Hard coding bands', () => {
        const coding = TRUTH_TASKS.filter((task) => task.category === 'coding');
        expect(coding.filter((task) => task.difficulty === 'Easy').map((task) => task.id)).toEqual(
            Array.from({ length: 12 }, (_, index) => 51 + index),
        );
        expect(coding.filter((task) => task.difficulty === 'Medium').map((task) => task.id)).toEqual(
            Array.from({ length: 15 }, (_, index) => 63 + index),
        );
        expect(coding.filter((task) => task.difficulty === 'Hard').map((task) => task.id)).toEqual(
            Array.from({ length: 23 }, (_, index) => 78 + index),
        );
    });

    it('keeps titles and prompts unique and does not expose reference solutions', () => {
        expect(new Set(TRUTH_TASKS.map((task) => task.title)).size).toBe(200);
        expect(new Set(TRUTH_TASKS.map((task) => task.prompt)).size).toBe(200);
        for (const task of TRUTH_TASKS) {
            expect(task).not.toHaveProperty('solution');
            if (task.category === 'coding') {
                expect(task.prompt).toContain(task.grader.functionName);
                expect(task.prompt).toContain('fenced JavaScript');
                expect(task.grader.tests).toHaveLength(CODING_TEST_COUNTS[task.id] ?? 3);
            }
        }
    });

    it('exports explicit non-official provenance and passes data validation', () => {
        expect(TRUTH_SUITE.taskCount).toBe(200);
        expect(TRUTH_SUITE.tasks).toBe(TRUTH_TASKS);
        expect(TRUTH_SUITE.officialTruth200).toBe(false);
        expect(TRUTH_SUITE.liveCodeBenchCompatible).toBe(false);
        expect(TRUTH_SUITE.comparableScores).toBe(false);
        expect(TRUTH_SUITE.categories).toBe(TRUTH_CATEGORY_METADATA);
        expect(TRUTH_CATEGORY_METADATA.find((entry) => entry.category === 'coding')).toEqual({
            category: 'coding',
            sectionLabel: 'Coding · Algorithms',
            sourceLabel: 'Algorithms',
            startId: 51,
            endId: 100,
            count: 50,
            description: 'Original JavaScript function-generation tasks with grader-only functional tests; public examples are test-only.',
        });
        expect(TRUTH_CATEGORY_METADATA.find((entry) => entry.category === 'science')).toEqual({
            category: 'science',
            sectionLabel: 'Science · Original four-choice',
            sourceLabel: 'Original generated',
            startId: 101,
            endId: 150,
            count: 50,
            description: 'Original introductory four-choice science questions; not GPQA rows and not GPQA-level.',
        });
        expect(TRUTH_TASKS.filter((task) => task.category === 'science').map((task) => task.sectionLabel)).toEqual(
            Array.from({ length: 50 }, () => 'Science · Original four-choice'),
        );
        expect(validateTruthTasks(TRUTH_TASKS)).toEqual({ valid: true, errors: [] });
    });

    it('exposes the integration API from the truth barrel', () => {
        expect(truthApi.TRUTH_TASKS).toBe(TRUTH_TASKS);
        expect(truthApi.TRUTH_SUITE).toBe(TRUTH_SUITE);
        expect(truthApi.gradeTruthTask).toBe(gradeTruthTask);
        expect(truthApi.validateTruthTasks).toBe(validateTruthTasks);
    });

    it('keeps root category exports distinct and metadata honest', () => {
        expect(benchApi.TRUTH_CATEGORY_METADATA).toBe(TRUTH_CATEGORY_METADATA);
        expect(benchApi.TRUTH_CATEGORIES).toBe(TRUTH_CATEGORY_METADATA);
        expect(benchApi.TRUTH_SUITE.categories).toBe(TRUTH_CATEGORY_METADATA);
        expect(benchApi.TRUTH_BOARD_CATEGORIES.map((category) => category.key)).toEqual([
            'math', 'coding', 'science', 'instruction',
        ]);
        expect(benchApi.TRUTH_BOARD_CATEGORIES.map((category) => [category.start, category.end])).toEqual([
            [1, 50], [51, 100], [101, 150], [151, 200],
        ]);
    });

    it('reports malformed collections instead of throwing', () => {
        const result = validateTruthTasks([null] as unknown as readonly TruthTask[]);
        expect(result).toEqual({
            valid: false,
            errors: [
                'Expected exactly 200 tasks; received 1.',
                'task[0] is not an object.',
                'math must contain exactly 50 tasks.',
                'coding must contain exactly 50 tasks.',
                'science must contain exactly 50 tasks.',
                'instruction must contain exactly 50 tasks.',
                'Coding bands must be 12 Easy / 15 Medium / 23 Hard; received 0/0/0.',
            ],
        });
    });

    it('reports an invalid science answer letter without corrupting key totals', () => {
        const invalidTasks = TRUTH_TASKS.map((task) => {
            if (task.id !== 101 || task.category !== 'science') return task;
            return {
                ...task,
                grader: { ...task.grader, answer: 'Z' },
            };
        }) as unknown as readonly TruthTask[];
        expect(validateTruthTasks(invalidTasks)).toEqual({
            valid: false,
            errors: ['task[100].grader.answer is invalid.'],
        });
    });

    it('rejects placeholder metadata without a source template', () => {
        const invalidTasks = TRUTH_TASKS.map((task) => {
            if (task.id !== 196 || task.category !== 'instruction') return task;
            return {
                ...task,
                grader: {
                    ...task.grader,
                    constraints: task.grader.constraints.map((constraint, index) =>
                        index === 0 ? { ...constraint, template: undefined } : constraint,
                    ),
                },
            };
        }) as unknown as readonly TruthTask[];
        expect(validateTruthTasks(invalidTasks)).toEqual({
            valid: false,
            errors: ['task[195].grader.constraints[0].template must be a non-empty source template.'],
        });
    });

    it('verifies every math answer key with exact boxed integers', async () => {
        const mathTasks = TRUTH_TASKS.filter((task) => task.category === 'math');
        expect(mathTasks.map((task) => {
            if (task.grader.type !== 'math') throw new Error('Math grader mismatch');
            return task.grader.answer;
        })).toEqual(MATH_EXPECTED_ANSWERS);
        for (const task of mathTasks) {
            if (task.grader.type !== 'math') throw new Error('Math grader mismatch');
            expect(task.prompt).toContain('\\boxed{...}');
            const correct = await gradeTruthTask(task, `work\\boxed{${task.grader.answer}}`);
            expect(correct.status).toBe('correct');
            const incorrect = await gradeTruthTask(task, `\\boxed{${task.grader.answer + 1}}`);
            expect(incorrect.status).toBe('incorrect');
        }
    });

    it('verifies every science answer key and rejects the other letters', async () => {
        const scienceTasks = TRUTH_TASKS.filter((task) => task.category === 'science');
        expect(scienceTasks.map((task) => {
            if (task.grader.type !== 'science') throw new Error('Science grader mismatch');
            return [task.grader.answer, task.grader.choices['ABCD'.indexOf(task.grader.answer)]];
        })).toEqual(SCIENCE_EXPECTED_ANSWERS);
        for (const task of scienceTasks) {
            if (task.grader.type !== 'science') throw new Error('Science grader mismatch');
            const renderedChoices = task.grader.choices.map((choice, index) =>
                `${String.fromCharCode(65 + index)}. ${choice}`,
            );
            const promptChoices = task.prompt.split('\n').filter((line) => /^[ABCD]\. /.test(line));
            expect(promptChoices).toEqual(renderedChoices);
            const correct = await gradeTruthTask(task, `Answer: ${task.grader.answer}`);
            expect(correct.status).toBe('correct');
            const wrong = task.grader.answer === 'A' ? 'B' : 'A';
            const incorrect = await gradeTruthTask(task, `Answer: ${wrong}`);
            expect(incorrect.status).toBe('incorrect');
        }
    });

    it('executes every coding reference solution against every functional test', async () => {
        const runtime = createLocalTruthCodeRuntime();
        for (const spec of CODING_TASK_SPECS) {
            const result = await runtime.execute(spec.solution, spec.functionName, spec.tests, 5000);
            expect(result.functionFound).toBe(true);
            expect(result.error).toBeUndefined();
            expect(result.results.map((test) => ({ name: test.name, passed: test.passed }))).toEqual(
                spec.tests.map((test) => ({ name: test.name, passed: true })),
            );
        }
    });
});
