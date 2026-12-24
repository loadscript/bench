import type {
    TruthCategoryMetadata,
    TruthCodeTest,
    TruthInstructionConstraint,
    TruthJsonField,
    TruthTask,
    TruthValidationResult,
} from './types';

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);
const isNonNegativeInteger = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Validate the data-only instruction constraint tree without executing it. */
function validateConstraint(
    constraint: TruthInstructionConstraint,
    path: string,
    errors: string[],
): void {
    if (!isRecord(constraint)) {
        errors.push(`${path} is not an object.`);
        return;
    }
    switch (constraint.type) {
        case 'contains':
        case 'excludes': {
            if (!Array.isArray(constraint.values) || constraint.values.length === 0
                || constraint.values.some((value) => typeof value !== 'string' || !value.trim())) {
                errors.push(`${path}.values must be a non-empty string array.`);
            }
            if (constraint.caseSensitive !== undefined && typeof constraint.caseSensitive !== 'boolean') {
                errors.push(`${path}.caseSensitive must be boolean.`);
            }
            if (constraint.match !== undefined && constraint.match !== 'word' && constraint.match !== 'substring') {
                errors.push(`${path}.match must be “word” or “substring”.`);
            }
            break;
        }
        case 'letterCase':
            if (constraint.type === 'letterCase' && constraint.case !== 'upper' && constraint.case !== 'lower') {
                errors.push(`${path}.case is invalid.`);
            }
            break;
        case 'wordCount':
            if (!isNonNegativeInteger(constraint.min) || !isNonNegativeInteger(constraint.max)
                || constraint.min > constraint.max) errors.push(`${path} has an invalid word range.`);
            break;
        case 'paragraphCount':
        case 'bulletCount':
        case 'lineCount':
            if (!isNonNegativeInteger(constraint.count)) errors.push(`${path}.count must be non-negative.`);
            break;
        case 'startsWith':
        case 'endsWith':
            if (typeof constraint.text !== 'string' || !constraint.text) errors.push(`${path}.text must be non-empty.`);
            if (constraint.caseSensitive !== undefined && typeof constraint.caseSensitive !== 'boolean') {
                errors.push(`${path}.caseSensitive must be boolean.`);
            }
            break;
        case 'jsonShape':
            if (!Array.isArray(constraint.fields) || constraint.fields.length === 0
                || constraint.fields.some((field: TruthJsonField) => !isRecord(field)
                    || typeof field.key !== 'string' || !field.key
                    || !['string', 'number', 'boolean', 'array', 'object'].includes(String(field.kind)))) {
                errors.push(`${path}.fields is invalid.`);
            } else if (new Set(constraint.fields.map((field: TruthJsonField) => field.key)).size !== constraint.fields.length) {
                errors.push(`${path}.fields contains duplicate keys.`);
            }
            if (constraint.allowAdditional !== undefined && typeof constraint.allowAdditional !== 'boolean') {
                errors.push(`${path}.allowAdditional must be boolean.`);
            }
            break;
        case 'placeholder': {
            if (typeof constraint.token !== 'string' || !constraint.token
                || typeof constraint.replacement !== 'string' || !constraint.replacement) {
                errors.push(`${path} needs a token and replacement.`);
            } else if (constraint.token === constraint.replacement || constraint.replacement.includes(constraint.token)) {
                errors.push(`${path} token and replacement must differ and the replacement cannot contain the token.`);
            }
            if (typeof constraint.template !== 'string' || !constraint.template) {
                errors.push(`${path}.template must be a non-empty source template.`);
            } else if (!constraint.template.includes(constraint.token)) {
                errors.push(`${path}.template must contain the placeholder token.`);
            }
            break;
        }
        default:
            errors.push(`${path} has an unknown constraint type.`);
    }
}

/**
 * Pure collection validation shared by discovery and the public default-suite
 * wrapper. It deliberately has no tasks-module import, avoiding a discovery cycle.
 */
export function validateTruthTaskCollection(
    tasks: readonly TruthTask[],
    categories?: readonly TruthCategoryMetadata[],
): TruthValidationResult {
    // Arbitrary plugin collections have no fixed total, category count, numeric
    // range, or Easy/Medium/Hard band invariants.
    const errors: string[] = [];
    if (!Array.isArray(tasks)) return { valid: false, errors: ['Task collection is not an array.'] };
    const ids = new Set<string>();
    const categoryCounts = new Map<string, number>();

    tasks.forEach((task, index) => {
        const path = `task[${index}]`;
        if (!isRecord(task)) {
            errors.push(`${path} is not an object.`);
            return;
        }
        if (typeof task.id !== 'string' || !task.id.trim()) errors.push(`${path}.id must be a non-empty string.`);
        else {
            if (ids.has(task.id)) errors.push(`${path}.id ${task.id} is duplicated.`);
            ids.add(task.id);
        }
        if (typeof task.title !== 'string' || !task.title.trim()) errors.push(`${path}.title is empty.`);
        if (typeof task.prompt !== 'string' || !task.prompt.trim()) errors.push(`${path}.prompt is empty.`);
        if (typeof task.category !== 'string' || !task.category.trim()) errors.push(`${path}.category is invalid.`);
        else categoryCounts.set(task.category, (categoryCounts.get(task.category) ?? 0) + 1);
        if (!['Easy', 'Medium', 'Hard'].includes(String(task.difficulty))) errors.push(`${path}.difficulty is invalid.`);

        const grader = task.grader;
        if (typeof grader === 'function') return;
        if (!isRecord(grader)) {
            errors.push(`${path}.grader is not an object.`);
            return;
        }
        switch (grader.type) {
            case 'math':
                if (typeof grader.answer !== 'number' || !Number.isSafeInteger(grader.answer)) {
                    errors.push(`${path}.grader.answer must be a safe integer.`);
                }
                break;
            case 'science':
                if (!['A', 'B', 'C', 'D'].includes(String(grader.answer))) errors.push(`${path}.grader.answer is invalid.`);
                if (!Array.isArray(grader.choices) || grader.choices.length !== 4
                    || grader.choices.some((choice: string) => typeof choice !== 'string' || !choice)
                    || new Set(grader.choices).size !== 4) {
                    errors.push(`${path}.grader.choices must contain four distinct non-empty strings.`);
                }
                break;
            case 'coding': {
                if (typeof grader.functionName !== 'string' || !IDENTIFIER.test(grader.functionName)) {
                    errors.push(`${path}.grader.functionName is not a valid identifier.`);
                }
                if (!Array.isArray(grader.tests) || grader.tests.length === 0) {
                    errors.push(`${path}.grader.tests must contain functional tests.`);
                } else {
                    const testNames = new Set<string>();
                    grader.tests.forEach((test: TruthCodeTest, testIndex: number) => {
                        if (!isRecord(test)) {
                            errors.push(`${path}.grader.tests[${testIndex}] is not an object.`);
                            return;
                        }
                        if (typeof test.name !== 'string' || !test.name || testNames.has(test.name)) {
                            errors.push(`${path}.grader.tests[${testIndex}] has an empty or duplicate name.`);
                        }
                        if (typeof test.name === 'string') testNames.add(test.name);
                        if (!Array.isArray(test.args) || !('expected' in test)) {
                            errors.push(`${path}.grader.tests[${testIndex}] is incomplete.`);
                        }
                    });
                }
                break;
            }
            case 'instruction':
                if (!Array.isArray(grader.constraints) || grader.constraints.length === 0) {
                    errors.push(`${path}.grader.constraints must be non-empty.`);
                } else {
                    grader.constraints.forEach((constraint: TruthInstructionConstraint, constraintIndex: number) => {
                        validateConstraint(constraint, `${path}.grader.constraints[${constraintIndex}]`, errors);
                        if (isRecord(constraint) && constraint.type === 'placeholder'
                            && typeof constraint.template === 'string' && constraint.template
                            && typeof task.prompt === 'string' && !task.prompt.includes(constraint.template)) {
                            errors.push(`${path}.prompt must include the placeholder source template.`);
                        }
                    });
                }
                break;
            case 'custom':
                if (typeof grader.grade !== 'function' && typeof grader.evaluate !== 'function') {
                    errors.push(`${path}.grader.custom needs a grade or evaluate function.`);
                }
                break;
            case 'exact':
                if (!('answer' in grader) || grader.answer === undefined) errors.push(`${path}.grader.answer is required.`);
                if (grader.caseSensitive !== undefined && typeof grader.caseSensitive !== 'boolean') {
                    errors.push(`${path}.grader.caseSensitive must be boolean.`);
                }
                if (grader.normalize !== undefined && !['trim', 'lowercase', 'none'].includes(String(grader.normalize))) {
                    errors.push(`${path}.grader.normalize is invalid.`);
                }
                if (grader.normalizeMultiline !== undefined && typeof grader.normalizeMultiline !== 'boolean') {
                    errors.push(`${path}.grader.normalizeMultiline must be boolean.`);
                }
                break;
            default:
                errors.push(`${path}.grader.type is unknown.`);
        }
    });

    if (Array.isArray(categories)) {
        const categoryIds = new Set<string>();
        for (const [index, category] of categories.entries()) {
            if (!isRecord(category) || typeof category.id !== 'string' || !category.id) {
                errors.push(`category[${index}].id is invalid.`);
                continue;
            }
            if (categoryIds.has(category.id)) errors.push(`category[${index}].id ${category.id} is duplicated.`);
            categoryIds.add(category.id);
            if (typeof category.order !== 'number' || !Number.isFinite(category.order)) {
                errors.push(`category[${index}].order must be finite.`);
            }
            if (typeof category.title !== 'string' || !category.title.trim()) {
                errors.push(`category ${category.id}.title is empty.`);
            }
            if (typeof category.section !== 'string' || !category.section.trim()) {
                errors.push(`category ${category.id}.section is empty.`);
            }
            const count = categoryCounts.get(category.id) ?? 0;
            // Partial/custom collections are valid; represented categories must
            // still have an exact dynamic question count.
            if (count > 0 && category.count !== count) {
                errors.push(`category ${category.id} count must be ${count}; received ${category.count}.`);
            }
        }
    }

    return { valid: errors.length === 0, errors };
}
