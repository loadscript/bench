import { describe, expect, it } from 'vitest';
import { CODING_TASK_SPECS } from './coding-data';
import { createLocalTruthCodeRuntime } from './code-runtime';
import { gradeTruthTask } from './grader';
import { getTruthTask, TRUTH_SUITE, TRUTH_TASKS } from './tasks';
import { TRUTH_CATEGORY_METADATA } from './metadata';
import { validateTruthTasks } from './validate';
import type { TruthTask } from './types';
import * as truthApi from './index';

// Independently transcribed answer keys guard against a task and its grader
// being changed together. These are expectations, not values read from specs.
const MATH_EXPECTED_ANSWERS = [
    708, 352, 37, 120, 0, 329, 32, 32, 125, 15,
    18, 90, 59, 24, 45, 47, 1267, 27, 22, 60,
    504, 210, 1260, 56, 21, 24, 66, 128, 280, 27216,
    486, 88, 180, 15, 1331, 29, 48, 100, 154, 144,
    121, 96, 465, 11, 7, 7, 110, 1023, 10, 120,
] as const;

const CODING_TEST_COUNTS: Readonly<Record<string, number>> = {
    reverseString: 4,
    range: 4,
    chunkArray: 5,
};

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

const mathTasks = TRUTH_TASKS.filter((task) => task.category === 'math');
const javascriptTasks = TRUTH_TASKS.filter((task) => task.category === 'javascript');
const scienceTasks = TRUTH_TASKS.filter((task) => task.category === 'science');
const instructionTasks = TRUTH_TASKS.filter((task) => task.category === 'instructions');

describe('plugin-discovered corpus', () => {
    it('has stable namespaced string IDs and arbitrary category counts', () => {
        expect(TRUTH_SUITE.taskCount).toBe(TRUTH_TASKS.length);
        expect(new Set(TRUTH_TASKS.map((task) => task.id)).size).toBe(TRUTH_TASKS.length);
        for (const task of TRUTH_TASKS) {
            expect(typeof task.id).toBe('string');
            expect(task.id).toMatch(/^.+-.+$/);
        }
        for (const [category, tasks] of [
            ['math', mathTasks], ['javascript', javascriptTasks],
            ['science', scienceTasks], ['instructions', instructionTasks],
        ] as const) {
            expect(tasks).toHaveLength(50);
            expect(TRUTH_SUITE.categories.find((entry) => entry.id === category)?.count).toBe(50);
            expect(tasks.every((task) => task.id.startsWith(`${category}-`))).toBe(true);
        }
        expect(mathTasks[0]?.id).toBe('math-arithmetic-blend');
        expect(javascriptTasks[0]?.id).toBe('javascript-add-two-numbers');
        expect(scienceTasks[0]?.id).toBe('science-electron-charge');
        expect(instructionTasks[0]?.id).toBe('instructions-radio-substring-brief');
        expect(getTruthTask(1)?.id).toBe('math-arithmetic-blend');
        expect(getTruthTask(51)?.id).toBe('javascript-add-two-numbers');
        expect(getTruthTask(101)?.id).toBe('science-electron-charge');
        expect(getTruthTask(151)?.id).toBe('instructions-radio-substring-brief');
        expect(TRUTH_CATEGORY_METADATA).toBe(TRUTH_SUITE.categories);
    });

    it('pins the migrated JavaScript 12 Easy, 15 Medium, and 23 Hard bands', () => {
        const band = (difficulty: string): number[] => javascriptTasks.flatMap((task, index) =>
            task.difficulty === difficulty ? [index] : [],
        );
        expect(band('Easy')).toEqual(Array.from({ length: 12 }, (_, index) => index));
        expect(band('Medium')).toEqual(Array.from({ length: 15 }, (_, index) => index + 12));
        expect(band('Hard')).toEqual(Array.from({ length: 23 }, (_, index) => index + 27));
    });

    it('keeps migrated titles and prompts unique and does not expose solutions', () => {
        for (const tasks of [mathTasks, javascriptTasks, scienceTasks, instructionTasks]) {
            expect(new Set(tasks.map((task) => task.title)).size).toBe(tasks.length);
            expect(new Set(tasks.map((task) => task.prompt)).size).toBe(tasks.length);
        }
        for (const task of TRUTH_TASKS) expect(task).not.toHaveProperty('solution');
        for (const task of javascriptTasks) {
            if (task.grader.type !== 'coding') throw new Error('JavaScript grader mismatch');
            expect(task.prompt).toContain(task.grader.functionName);
            expect(task.prompt).toContain('fenced JavaScript');
            expect(task.grader.tests).toHaveLength(CODING_TEST_COUNTS[task.grader.functionName] ?? 3);
        }
    });

    it('exports explicit non-official provenance and passes data validation', () => {
        expect(TRUTH_SUITE.name).toBe('Agentic Benchmark');
        expect(TRUTH_SUITE.tasks).toBe(TRUTH_TASKS);
        expect(TRUTH_SUITE.officialTruth200).toBe(false);
        expect(TRUTH_SUITE.liveCodeBenchCompatible).toBe(false);
        expect(TRUTH_SUITE.comparableScores).toBe(false);
        expect(TRUTH_SUITE.categories).toBe(TRUTH_CATEGORY_METADATA);
        expect(TRUTH_CATEGORY_METADATA.find((entry) => entry.id === 'javascript')).toMatchObject({
            category: 'javascript',
            title: 'JavaScript',
            count: 50,
            language: 'javascript',
        });
        expect(TRUTH_CATEGORY_METADATA.find((entry) => entry.id === 'science')).toMatchObject({
            category: 'science',
            sectionLabel: 'Science · Original four-choice',
            description: 'Original introductory four-choice science questions; not GPQA rows and not GPQA-level.',
            count: 50,
        });
        expect(TRUTH_CATEGORY_METADATA.find((entry) => entry.id === 'math')?.sourcePath).toBe(
            '../questions/math/index.ts',
        );
        expect(scienceTasks.map((task) => task.sectionLabel)).toEqual(
            Array.from({ length: 50 }, () => 'Science · Original four-choice'),
        );
        expect(TRUTH_SUITE.provenance).toContain('Science items are not GPQA rows or GPQA-level.');
        expect(validateTruthTasks(TRUTH_TASKS)).toEqual({ valid: true, errors: [] });
    });

    it('exposes the integration API from the truth barrel', () => {
        expect(truthApi.TRUTH_TASKS).toBe(TRUTH_TASKS);
        expect(truthApi.TRUTH_SUITE).toBe(TRUTH_SUITE);
        expect(truthApi.gradeTruthTask).toBe(gradeTruthTask);
        expect(truthApi.validateTruthTasks).toBe(validateTruthTasks);
    });

    it('reports malformed collections without fixed suite invariants', () => {
        expect(validateTruthTasks([null] as unknown as readonly TruthTask[], [])).toEqual({
            valid: false,
            errors: ['task[0] is not an object.'],
        });
    });

    it('reports an invalid science answer letter at its discovered position', () => {
        const first = scienceTasks[0];
        if (!first) throw new Error('Missing science fixture');
        const invalidTasks = TRUTH_TASKS.map((task) => task === first
            ? { ...task, grader: { ...task.grader, answer: 'Z' } }
            : task) as unknown as readonly TruthTask[];
        expect(validateTruthTasks(invalidTasks)).toEqual({
            valid: false,
            errors: [`task[${TRUTH_TASKS.indexOf(first)}].grader.answer is invalid.`],
        });
    });

    it('rejects placeholder metadata without a source template', () => {
        const first = instructionTasks[45];
        if (!first || first.grader.type !== 'instruction') throw new Error('Missing placeholder fixture');
        const invalidTasks = TRUTH_TASKS.map((task) => task === first
            ? {
                  ...task,
                  grader: {
                      ...task.grader,
                      constraints: task.grader.constraints.map((constraint, index) =>
                          index === 0 ? { ...constraint, template: undefined } : constraint,
                      ),
                  },
              }
            : task) as unknown as readonly TruthTask[];
        expect(validateTruthTasks(invalidTasks)).toEqual({
            valid: false,
            errors: [`task[${TRUTH_TASKS.indexOf(first)}].grader.constraints[0].template must be a non-empty source template.`],
        });
    });

    it('verifies every math answer key with exact boxed integers', async () => {
        expect(mathTasks.map((task) => {
            if (task.grader.type !== 'math') throw new Error('Math grader mismatch');
            return task.grader.answer;
        })).toEqual(MATH_EXPECTED_ANSWERS);
        for (const task of mathTasks) {
            if (task.grader.type !== 'math') throw new Error('Math grader mismatch');
            expect(task.prompt).toContain('\\boxed{...}');
            expect((await gradeTruthTask(task, `work\\boxed{${task.grader.answer}}`)).status).toBe('correct');
            expect((await gradeTruthTask(task, `\\boxed{${task.grader.answer + 1}}`)).status).toBe('incorrect');
        }
    });

    it('verifies every science answer key and rejects the other letters', async () => {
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
            expect((await gradeTruthTask(task, `Answer: ${task.grader.answer}`)).status).toBe('correct');
            const wrong = task.grader.answer === 'A' ? 'B' : 'A';
            expect((await gradeTruthTask(task, `Answer: ${wrong}`)).status).toBe('incorrect');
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
