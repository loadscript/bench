import { CODING_TASK_SPECS } from './coding-data';
import { INSTRUCTION_TASK_SPECS } from './instruction-data';
import { MATH_TASK_SPECS } from './math-data';
import {
    TRUTH_CATEGORY_METADATA,
    truthCodingDifficulty,
    truthCategoryMetadata,
    truthDifficultyFor,
} from './metadata';
import { SCIENCE_TASK_SPECS } from './science-data';

import type {
    TruthCategory,
    TruthCodingTask,
    TruthInstructionTask,
    TruthMathTask,
    TruthScienceTask,
    TruthSuiteMetadata,
    TruthTask,
} from './types';

// Reuse the raw category label so public metadata and bundled science tasks
// cannot drift into separate provenance descriptions.
export const TRUTH_SCIENCE_SECTION_LABEL = truthCategoryMetadata('science').sectionLabel;

// Category factories keep IDs stable by construction: array position is the
// only source of an ID, and no task is inserted or removed at runtime.
const mathTasks = MATH_TASK_SPECS.map((spec, index): TruthMathTask => {
    const id = index + 1;
    return {
        id,
        sectionLabel: truthCategoryMetadata('math').sectionLabel,
        title: spec.title,
        prompt: `${spec.prompt}\n\nFinish with the integer in the last \\boxed{...} marker.`,
        category: 'math',
        difficulty: spec.difficulty,
        grader: { type: 'math', answer: spec.answer },
    };
});

const codingTasks = CODING_TASK_SPECS.map((spec, index): TruthCodingTask => {
    const id = index + 51;
    return {
        id,
        sectionLabel: truthCategoryMetadata('coding').sectionLabel,
        title: spec.title,
        prompt: spec.prompt,
        category: 'coding',
        difficulty: truthCodingDifficulty(id),
        grader: {
            type: 'coding',
            functionName: spec.functionName,
            tests: spec.tests,
        },
    };
});

const scienceTasks = SCIENCE_TASK_SPECS.map((spec, index): TruthScienceTask => {
    const id = index + 101;
    const choices = spec.choices.map((choice, choiceIndex) =>
        `${String.fromCharCode(65 + choiceIndex)}. ${choice}`,
    );
    return {
        id,
        sectionLabel: TRUTH_SCIENCE_SECTION_LABEL,
        title: spec.title,
        prompt: `${spec.question}\n\n${choices.join('\n')}\n\nChoose one option and finish with “Answer: A”, “Answer: B”, “Answer: C”, or “Answer: D”.`,
        category: 'science',
        difficulty: spec.difficulty,
        grader: { type: 'science', answer: spec.answer, choices: spec.choices },
    };
});

const instructionTasks = INSTRUCTION_TASK_SPECS.map((spec, index): TruthInstructionTask => {
    const id = index + 151;
    return {
        id,
        sectionLabel: truthCategoryMetadata('instruction').sectionLabel,
        title: spec.title,
        prompt: spec.prompt,
        category: 'instruction',
        difficulty: truthDifficultyFor(index + 1),
        grader: { type: 'instruction', constraints: spec.constraints },
    };
});

// The exported array is ordered by the four contractual ID ranges.
export const TRUTH_TASKS: readonly TruthTask[] = [
    ...mathTasks,
    ...codingTasks,
    ...scienceTasks,
    ...instructionTasks,
];

/** Suite metadata makes provenance and non-comparability explicit to callers. */
export const TRUTH_SUITE: TruthSuiteMetadata = {
    name: 'Original 200 — Truth-inspired generated suite',
    taskCount: 200,
    tasks: TRUTH_TASKS,
    // The suite and raw metadata share one source of truth for every category.
    categories: TRUTH_CATEGORY_METADATA,
    provenance: 'Original deterministic AIME-style, Algorithms, introductory four-choice science, and IFEval-style tasks generated locally; no upstream benchmark rows are copied. Science items are not GPQA rows or GPQA-level.',
    officialTruth200: false,
    liveCodeBenchCompatible: false,
    comparableScores: false,
};

// Convenience lookup for providers without exposing mutable category state.
export function getTruthTask(id: number): TruthTask | undefined {
    return TRUTH_TASKS.find((task) => task.id === id);
}

export function getTruthTasks(category: TruthCategory): readonly TruthTask[] {
    return TRUTH_TASKS.filter((task) => task.category === category);
}
