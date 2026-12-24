import { describe, expect, it } from 'vitest';
import {
    createTruthSuiteFromPlugins,
    discoverTruthSuite,
} from '../truth/discovery';
import { TRUTH_SUITE, TRUTH_TASKS } from '../truth/tasks';
import { createTruthSuiteFromTasks } from './catalog';
import { validateTruthTasks } from '../truth/validate';
import type { TruthCategoryPlugin } from '../truth/types';

const plugin = (
    id: string,
    order: number,
    count: number,
): TruthCategoryPlugin => ({
    id,
    title: id,
    section: id,
    order,
    questions: Array.from({ length: count }, (_, index) => ({
        id: `${id}-${index + 1}`,
        title: `${id} question ${index + 1}`,
        prompt: `Return ${id}-${index + 1}.`,
        answer: `${id}-${index + 1}`,
    })),
});

describe('eager question discovery', () => {
    it('discovers every required category with dynamic counts and stable string IDs', () => {
        // Required bundled categories are a floor, not a fixed suite total:
        // future plugins may extend the discovered corpus without renumbering it.
        const required = [
            'math', 'english', 'science', 'instructions', 'javascript', 'coding',
            'typescript', 'python', 'rust', 'java', 'tool-usage',
        ];
        expect(TRUTH_SUITE.categories.map((category) => category.id)).toEqual(
            expect.arrayContaining(required),
        );
        const taskCount = TRUTH_SUITE.tasks.length;
        expect(TRUTH_SUITE.taskCount).toBe(taskCount);
        expect(TRUTH_SUITE.questionCount).toBe(taskCount);
        expect(TRUTH_TASKS).toHaveLength(taskCount);
        expect(new Set(TRUTH_TASKS.map((task) => task.id)).size).toBe(TRUTH_TASKS.length);
        expect(TRUTH_TASKS.every((task) => typeof task.id === 'string' && task.id.length > 0)).toBe(true);

        // Every shipped category has at least 30 tasks, and its metadata count
        // must describe the actual tasks rather than a separate fixed catalog.
        for (const category of TRUTH_SUITE.categories) {
            const categoryTasks = TRUTH_TASKS.filter((task) => task.category === category.id);
            expect(category.count).toBe(categoryTasks.length);
            expect(category.count).toBeGreaterThanOrEqual(30);
            expect(category.category).toBe(category.id);
        }
        const categoryTaskSum = TRUTH_SUITE.categories.reduce(
            (sum, category) => sum + category.count,
            0,
        );
        expect(categoryTaskSum).toBe(taskCount);
        expect(TRUTH_SUITE.categories.map((category) => [category.order, category.id])).toEqual(
            [...TRUTH_SUITE.categories.map((category) => [category.order, category.id])]
                .sort((left, right) => left[0] - right[0] || String(left[1]).localeCompare(String(right[1]))),
        );
        expect(validateTruthTasks(TRUTH_TASKS, TRUTH_SUITE.categories)).toEqual({ valid: true, errors: [] });
    });

    it('pins only the shipped 410-question default corpus', () => {
        // This exact total belongs to the bundled default, not to the generic
        // discovery pipeline: injected and custom suites remain arbitrary.
        const expectedCounts = {
            math: 50,
            english: 30,
            science: 50,
            instructions: 50,
            coding: 30,
            javascript: 50,
            typescript: 30,
            python: 30,
            rust: 30,
            java: 30,
            'tool-usage': 30,
        };
        const actualCounts = Object.fromEntries(TRUTH_SUITE.categories.map((category) => [
            category.id,
            TRUTH_TASKS.filter((task) => task.category === category.id).length,
        ]));
        expect(TRUTH_SUITE.categories).toHaveLength(11);
        expect(actualCounts).toEqual(expectedCounts);
        expect(TRUTH_TASKS).toHaveLength(410);
    });

    it('normalizes arbitrary category sizes and explicit deterministic order', () => {
        const suite = createTruthSuiteFromPlugins([plugin('zeta', 20, 3), plugin('alpha', 10, 1)]);
        expect(suite.taskCount).toBe(4);
        expect(suite.categories.map((category) => [category.id, category.count])).toEqual([
            ['alpha', 1], ['zeta', 3],
        ]);
        expect(suite.tasks.map((task) => task.id)).toEqual([
            'alpha-1', 'zeta-1', 'zeta-2', 'zeta-3',
        ]);
        expect(validateTruthTasks(suite.tasks, suite.categories)).toEqual({ valid: true, errors: [] });
        const injectedMath = createTruthSuiteFromPlugins([plugin('math', 10, 1)]);
        expect(validateTruthTasks(injectedMath.tasks)).toEqual({ valid: true, errors: [] });
    });

    it('retains interleaved injected task order', () => {
        const source = createTruthSuiteFromPlugins([plugin('zeta', 20, 2), plugin('alpha', 10, 1)]);
        const zeta = source.tasks.filter((task) => task.category === 'zeta');
        const alpha = source.tasks.find((task) => task.category === 'alpha');
        if (!alpha) throw new Error('Missing alpha fixture');
        const injected = createTruthSuiteFromTasks([zeta[0]!, alpha, zeta[1]!]);
        expect(injected.tasks.map((task) => task.id)).toEqual(['zeta-1', 'alpha-1', 'zeta-2']);
        expect(injected.tasks.map((task) => task.ordinal)).toEqual([1, 2, 3]);
        expect(injected.taskCount).toBe(3);
    });

    it('accepts standalone question modules without a central registry', () => {
        const discovered = discoverTruthSuite(
            {
                '../questions/zeta/index.ts': { default: plugin('zeta', 20, 1) },
            },
            {
                '../questions/alpha/drop.question.ts': {
                    question: {
                        id: 'alpha-drop',
                        title: 'Drop-in',
                        prompt: 'Return alpha-drop.',
                        answer: 'alpha-drop',
                    },
                },
            },
        );
        expect(discovered.suite.categories.map((category) => category.id)).toEqual(['alpha', 'zeta']);
        expect(discovered.suite.tasks.map((task) => task.id)).toEqual(['alpha-drop', 'zeta-1']);
    });

    it('retains distinct named questions and rejects duplicate alpha-1 definitions', () => {
        const category = plugin('alpha', 10, 1);
        const first = category.questions[0]!;
        const second = {
            ...first,
            id: 'alpha-2',
            title: 'Alpha question 2',
            prompt: 'Return alpha-2.',
            answer: 'alpha-2',
        };
        const discovered = discoverTruthSuite({
            '../questions/alpha/index.ts': {
                default: category,
                questions: [first, second],
            },
        }, {});

        expect(discovered.suite.tasks.map((task) => task.id)).toEqual(['alpha-1', 'alpha-2']);
        expect(discovered.suite.categories.map((item) => [item.id, item.count])).toEqual([['alpha', 2]]);
        expect(discovered.suite.tasks.map((task) => task.prompt)).toEqual([
            'Return alpha-1.',
            'Return alpha-2.',
        ]);

        expect(() => discoverTruthSuite({
            '../questions/alpha/index.ts': {
                default: category,
                // A separate definition with the same ID is not an alias for
                // the category's original object and must remain an error.
                questions: [{ ...first }, second],
            },
        }, {})).toThrow(/alpha\/index\.ts.*Duplicate question ID: alpha-1/);
    });

    it('rejects malformed mixed arrays and ambiguous named arrays without dropping entries', () => {
        const category = plugin('alpha', 10, 1);
        const first = category.questions[0]!;
        expect(() => discoverTruthSuite({
            '../questions/alpha/index.ts': {
                default: category,
                questions: [first, { id: 'alpha-malformed', title: 'Malformed' }],
            },
        }, {})).toThrow(/alpha\/index\.ts.*question 2 needs a title and prompt/);

        expect(() => discoverTruthSuite({
            '../questions/alpha/index.ts': {
                default: category,
                category: plugin('beta', 20, 1),
                questions: [{
                    ...first,
                    id: 'alpha-2',
                    title: 'Alpha question 2',
                    prompt: 'Return alpha-2.',
                    answer: 'alpha-2',
                }],
            },
        }, {})).toThrow(/alpha\/index\.ts.*ambiguous with multiple category exports/);
    });
});
