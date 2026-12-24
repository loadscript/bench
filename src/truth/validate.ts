import { TRUTH_CATEGORY_METADATA, truthCategoryMetadata } from './metadata';
import { TRUTH_SCIENCE_SECTION_LABEL, TRUTH_TASKS } from './tasks';
import type {
    TruthCodeTest,
    TruthInstructionConstraint,
    TruthJsonField,
    TruthTask,
    TruthValidationResult,
} from './types';

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const CATEGORIES = ['math', 'coding', 'science', 'instruction'] as const;
const EXPECTED_RANGES = {
    math: [1, 50],
    coding: [51, 100],
    science: [101, 150],
    instruction: [151, 200],
} as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

const isNonNegativeInteger = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** Validate the data-only instruction constraint tree without executing it. */
function validateConstraint(constraint: TruthInstructionConstraint, path: string, errors: string[]): void {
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
            const match = (constraint as TruthInstructionConstraint & { match?: unknown }).match;
            if (match !== undefined && match !== 'word' && match !== 'substring') {
                errors.push(`${path}.match must be “word” or “substring”.`);
            }
            break;
        }
        case 'letterCase':
            if (constraint.case !== 'upper' && constraint.case !== 'lower') errors.push(`${path}.case is invalid.`);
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
            const template = (constraint as TruthInstructionConstraint & { template?: unknown }).template;
            if (typeof constraint.token !== 'string' || !constraint.token
                || typeof constraint.replacement !== 'string' || !constraint.replacement) {
                errors.push(`${path} needs a token and replacement.`);
            } else if (constraint.token === constraint.replacement || constraint.replacement.includes(constraint.token)) {
                errors.push(`${path} token and replacement must differ and the replacement cannot contain the token.`);
            }
            if (typeof template !== 'string' || !template) {
                errors.push(`${path}.template must be a non-empty source template.`);
            } else if (typeof constraint.token === 'string' && !template.includes(constraint.token)) {
                errors.push(`${path}.template must contain the placeholder token.`);
            }
            break;
        }
        default:
            errors.push(`${path} has an unknown constraint type.`);
    }
}

/**
 * Validate count, ordering, uniqueness, category ranges, difficulty bands,
 * and every grader's data contract. The default validates the bundled suite.
 */
export function validateTruthTasks(tasks: readonly TruthTask[] = TRUTH_TASKS): TruthValidationResult {
    const errors: string[] = [];
    if (!Array.isArray(tasks)) return { valid: false, errors: ['Task collection is not an array.'] };
    if (tasks.length !== 200) errors.push(`Expected exactly 200 tasks; received ${tasks.length}.`);

    const ids = new Set<number>();
    const titles = new Set<string>();
    const prompts = new Set<string>();
    const categoryCounts: Record<string, number> = { math: 0, coding: 0, science: 0, instruction: 0 };

    tasks.forEach((task, index) => {
        const path = `task[${index}]`;
        if (task === null || typeof task !== 'object') {
            errors.push(`${path} is not an object.`);
            return;
        }
        const expectedId = index + 1;
        if (task.id !== expectedId) errors.push(`${path}.id must be ${expectedId}.`);
        if (ids.has(task.id)) errors.push(`${path}.id ${task.id} is duplicated.`);
        ids.add(task.id);
        if (!task.title || titles.has(task.title)) errors.push(`${path}.title is empty or duplicated.`);
        titles.add(task.title);
        if (!task.prompt || prompts.has(task.prompt)) errors.push(`${path}.prompt is empty or duplicated.`);
        prompts.add(task.prompt);
        if (!CATEGORIES.includes(task.category)) errors.push(`${path}.category is invalid.`);
        else categoryCounts[task.category]++;
        if (!['Easy', 'Medium', 'Hard'].includes(task.difficulty)) errors.push(`${path}.difficulty is invalid.`);

        const metadata = TRUTH_CATEGORY_METADATA.find((entry) => entry.category === task.category);
        if (!metadata) {
            errors.push(`${path} has no category metadata.`);
        } else {
            if (task.id < metadata.startId || task.id > metadata.endId) {
                errors.push(`${path}.id is outside the ${task.category} range.`);
            }
            const sectionLabels = task.category === 'science'
                ? [metadata.sectionLabel, TRUTH_SCIENCE_SECTION_LABEL]
                : [metadata.sectionLabel];
            // Legacy labels remain valid for externally constructed science
            // tasks; the bundled corpus uses the explicit original-format label.
            if (!sectionLabels.includes(task.sectionLabel)) errors.push(`${path}.sectionLabel is inconsistent.`);
        }

        if (task.category === 'coding') {
            const expectedDifficulty = task.id <= 62 ? 'Easy' : task.id <= 77 ? 'Medium' : 'Hard';
            if (task.difficulty !== expectedDifficulty) errors.push(`${path} has the wrong coding difficulty band.`);
        }

        const grader = task.grader;
        if (grader === null || typeof grader !== 'object') {
            errors.push(`${path}.grader is not an object.`);
            return;
        }
        const expectedGraderType = task.category === 'instruction' ? 'instruction' : task.category;
        if (grader.type !== expectedGraderType) errors.push(`${path}.grader.type does not match category.`);

        if (grader.type === 'math') {
            if (typeof grader.answer !== 'number' || !Number.isSafeInteger(grader.answer)) {
                errors.push(`${path}.grader.answer must be a safe integer.`);
            }
        } else if (grader.type === 'science') {
            if (!['A', 'B', 'C', 'D'].includes(grader.answer)) errors.push(`${path}.grader.answer is invalid.`);
            if (!Array.isArray(grader.choices) || grader.choices.length !== 4
                || grader.choices.some((choice: string) => typeof choice !== 'string' || !choice)
                || new Set(grader.choices).size !== 4) {
                errors.push(`${path}.grader.choices must contain four distinct non-empty strings.`);
            }
        } else if (grader.type === 'coding') {
            if (typeof grader.functionName !== 'string' || !IDENTIFIER.test(grader.functionName)) {
                errors.push(`${path}.grader.functionName is not a valid identifier.`);
            }
            if (!Array.isArray(grader.tests) || grader.tests.length < 3) {
                errors.push(`${path}.grader.tests must contain at least three functional tests.`);
            } else {
                const testNames = new Set<string>();
                grader.tests.forEach((test: TruthCodeTest, testIndex: number) => {
                    if (test === null || typeof test !== 'object') {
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
        } else if (grader.type === 'instruction') {
            if (!Array.isArray(grader.constraints) || grader.constraints.length === 0) {
                errors.push(`${path}.grader.constraints must be non-empty.`);
            } else {
                grader.constraints.forEach((constraint: TruthInstructionConstraint, constraintIndex: number) => {
                    validateConstraint(constraint, `${path}.grader.constraints[${constraintIndex}]`, errors);
                    if (constraint && typeof constraint === 'object' && constraint.type === 'placeholder') {
                        const template = (constraint as TruthInstructionConstraint & { template?: unknown }).template;
                        if (typeof template === 'string' && template && !task.prompt.includes(template)) {
                            errors.push(`${path}.prompt must include the placeholder source template.`);
                        }
                    }
                });
            }
        }
    });

    for (const category of CATEGORIES) {
        const metadata = truthCategoryMetadata(category);
        if (categoryCounts[category] !== 50) errors.push(`${category} must contain exactly 50 tasks.`);
        if (metadata.count !== 50) errors.push(`${category} metadata count must be 50.`);
        const [startId, endId] = EXPECTED_RANGES[category];
        if (metadata.startId !== startId || metadata.endId !== endId) {
            errors.push(`${category} metadata range must be ${startId}–${endId}.`);
        }
    }
    const instructionTaskCount = tasks.filter((task) =>
        task && typeof task === 'object' && task.category === 'instruction',
    ).length;
    if (instructionTaskCount === 50) {
        const composedInstructionCount = tasks.filter((task) =>
            task && typeof task === 'object' && task.category === 'instruction'
            && task.grader && task.grader.type === 'instruction'
            && Array.isArray(task.grader.constraints) && task.grader.constraints.length >= 2,
        ).length;
        if (composedInstructionCount < 20) {
            errors.push(`Instruction tasks must include at least 20 composed tasks; received ${composedInstructionCount}.`);
        }
    }

    // The bundled science key is balanced without relying on choice order in
    // the source specs. Skip this aggregate check for partial test collections.
    const scienceKeyCounts: Record<'A' | 'B' | 'C' | 'D', number> = { A: 0, B: 0, C: 0, D: 0 };
    let scienceKeyCount = 0;
    for (const task of tasks) {
        if (task && typeof task === 'object' && task.category === 'science'
            && task.grader && task.grader.type === 'science') {
            // Validate malformed external input without allowing an invalid
            // answer letter to become an any-typed record index.
            const answer: unknown = task.grader.answer;
            if (answer === 'A' || answer === 'B' || answer === 'C' || answer === 'D') {
                scienceKeyCounts[answer]++;
            }
            scienceKeyCount++;
        }
    }
    if (scienceKeyCount === 50) {
        for (const letter of ['A', 'B', 'C', 'D'] as const) {
            if (scienceKeyCounts[letter] < 12 || scienceKeyCounts[letter] > 13) {
                errors.push(`Science answer key ${letter} must occur 12–13 times; received ${scienceKeyCounts[letter]}.`);
            }
        }
    }

    const easy = tasks.filter((task) => task && typeof task === 'object' && task.category === 'coding' && task.difficulty === 'Easy').length;
    const medium = tasks.filter((task) => task && typeof task === 'object' && task.category === 'coding' && task.difficulty === 'Medium').length;
    const hard = tasks.filter((task) => task && typeof task === 'object' && task.category === 'coding' && task.difficulty === 'Hard').length;
    if (easy !== 12 || medium !== 15 || hard !== 23) {
        errors.push(`Coding bands must be 12 Easy / 15 Medium / 23 Hard; received ${easy}/${medium}/${hard}.`);
    }

    return { valid: errors.length === 0, errors };
}
