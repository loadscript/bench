// Compatibility barrel for the canonical eager discovery implementation in
// truth/discovery.ts. There is only one import.meta.glob registry.
import {
    createTruthSuiteFromPlugins,
    discoverQuestionPlugins as discoverPlugins,
    discoverTruthSuite,
} from '../truth/discovery';
import { getTruthTask, TRUTH_SUITE, TRUTH_TASKS, TRUTH_QUESTION_PLUGINS } from '../truth/tasks';
import type { TruthCategoryPlugin, TruthQuestionDefinition, TruthSuiteMetadata, TruthTask } from '../truth/types';

export const QUESTION_PLUGINS = TRUTH_QUESTION_PLUGINS;
export const QUESTION_CATEGORIES = TRUTH_SUITE.categories;
export const QUESTION_TASKS = TRUTH_TASKS;
export const QUESTION_SUITE = TRUTH_SUITE;

export { discoverTruthSuite };
export const discoverQuestionPlugins = discoverPlugins;
export const createTruthSuite = (plugins: readonly TruthCategoryPlugin[] = TRUTH_QUESTION_PLUGINS): TruthSuiteMetadata =>
    createTruthSuiteFromPlugins(plugins);

/** Adapt an injected task array into the same plugin normalization pipeline. */
export function createTruthSuiteFromTasks(
    tasks: readonly TruthTask[],
    categoriesOrName: readonly TruthCategoryPlugin[] | string = [],
    name = 'Injected Truth suite',
): TruthSuiteMetadata {
    const suppliedName = typeof categoriesOrName === 'string' ? categoriesOrName : name;
    const suppliedCategories = typeof categoriesOrName === 'string' ? [] : categoriesOrName;
    const ids = [...new Set(tasks.map((task) => task.category))];
    const plugins = suppliedCategories.length > 0
        ? suppliedCategories.map((category) => ({
              ...category,
              questions: tasks.filter((task) => task.category === category.id) as unknown as readonly TruthQuestionDefinition[],
          }))
        : ids.map((id, order): TruthCategoryPlugin => ({
              id,
              title: id,
              section: id,
              order,
              questions: tasks.filter((task) => task.category === id) as unknown as readonly TruthQuestionDefinition[],
          }));
    const suite = createTruthSuiteFromPlugins(plugins);
    const normalizedById = new Map(suite.tasks.map((task) => [String(task.id), task]));
    // Category descriptors are ordered, but an injected task array retains its
    // authored execution order even when categories are interleaved.
    const orderedTasks = tasks.map((task, index) => ({
        ...(normalizedById.get(String(task.id)) ?? task),
        ordinal: index + 1,
    }));
    return {
        ...suite,
        name: suppliedName,
        taskCount: orderedTasks.length,
        questionCount: orderedTasks.length,
        tasks: orderedTasks,
    };
}

export function getQuestionTask(id: string | number): TruthTask | undefined {
    return getTruthTask(id);
}

export function getQuestionTasks(category: string): readonly TruthTask[] {
    // Do not remap arbitrary category names to unrelated plugin content.
    return QUESTION_TASKS.filter((task) => task.category === category);
}
