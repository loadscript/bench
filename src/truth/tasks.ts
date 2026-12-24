import { discoverTruthSuite } from './discovery';
import type { TruthCategory, TruthTask } from './types';

const discovered = discoverTruthSuite();

/** The eager Vite glob result, exposed for inspection and integration tests. */
export const TRUTH_QUESTION_PLUGINS = discovered.plugins;
export const TRUTH_CATEGORY_PLUGINS = discovered.plugins;

/** Discovered defaults; no central category or question registration is needed. */
export const TRUTH_TASKS: readonly TruthTask[] = discovered.suite.tasks;

/** Dynamic suite metadata; taskCount is deliberately a number, never a literal. */
export const TRUTH_SUITE = discovered.suite;

/** Keep the old science label export as a derived compatibility view. */
export const TRUTH_SCIENCE_SECTION_LABEL =
    TRUTH_SUITE.categories.find((category) => category.id === 'science')?.sectionLabel
    ?? 'Science · Original four-choice';

const tasksFor = (category: string): readonly TruthTask[] =>
    TRUTH_TASKS.filter((task) => task.category === category);

/** Look up by stable string ID; numeric legacy lookups remain accepted. */
export function getTruthTask(id: string | number): TruthTask | undefined {
    const key = String(id);
    const direct = TRUTH_TASKS.find((task) => String(task.id) === key || task.questionId === key);
    if (direct) return direct;
    if (typeof id !== 'number' && !/^\d+$/.test(key)) return undefined;
    const numeric = Number(key);
    // Migrated plugins carry their original position as metadata; new
    // plugins fall back to their dynamic ordinal. No suite range is assumed.
    const legacy = TRUTH_TASKS.find((task) => task.legacyId === numeric);
    if (legacy) return legacy;
    return TRUTH_TASKS.find((task) => task.ordinal === numeric);
}

export function getTruthTasks(category: TruthCategory): readonly TruthTask[] {
    // Category IDs are exact plugin keys; in particular, coding is the real
    // language-neutral plugin rather than an alias for the 50 JavaScript tasks.
    return tasksFor(category);
}
