import { TRUTH_SUITE, TRUTH_TASKS } from './tasks';
import { validateTruthTaskCollection } from './validate-core';
import type { TruthCategoryMetadata, TruthTask, TruthValidationResult } from './types';

/**
 * Validate the discovered default suite when called without arguments, while
 * keeping arbitrary injected collections independent of bundled metadata.
 */
export function validateTruthTasks(
    tasks: readonly TruthTask[] = TRUTH_TASKS,
    categories?: readonly TruthCategoryMetadata[],
): TruthValidationResult {
    const metadataCategories = categories ?? (tasks === TRUTH_TASKS ? TRUTH_SUITE.categories : undefined);
    return validateTruthTaskCollection(tasks, metadataCategories);
}
