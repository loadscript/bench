import type {
    TruthCategory,
    TruthCategoryMetadata,
    TruthDifficulty,
} from './types';

// Style labels describe generated task formats, not copied upstream rows.
// Science explicitly identifies its original generated provenance as well.
export const TRUTH_CATEGORY_METADATA: readonly TruthCategoryMetadata[] = [
    {
        category: 'math',
        sectionLabel: 'Math · AIME-style',
        sourceLabel: 'AIME-style',
        startId: 1,
        endId: 50,
        count: 50,
        description: 'Original integer-answer arithmetic, number theory, combinatorics, geometry, sequences, and algebra problems.',
    },
    {
        category: 'coding',
        sectionLabel: 'Coding · Algorithms',
        sourceLabel: 'Algorithms',
        startId: 51,
        endId: 100,
        count: 50,
        description: 'Original JavaScript function-generation tasks with grader-only functional tests; public examples are test-only.',
    },
    {
        category: 'science',
        sectionLabel: 'Science · Original four-choice',
        sourceLabel: 'Original generated',
        startId: 101,
        endId: 150,
        count: 50,
        description: 'Original introductory four-choice science questions; not GPQA rows and not GPQA-level.',
    },
    {
        category: 'instruction',
        sectionLabel: 'Instruction · IFEval-style',
        sourceLabel: 'IFEval-style',
        startId: 151,
        endId: 200,
        count: 50,
        description: 'Original prompts with composable, deterministic instruction-following constraints.',
    },
] as const;

// A short alias keeps integration code readable without duplicating metadata.
export const TRUTH_CATEGORIES = TRUTH_CATEGORY_METADATA;

export function truthCategoryMetadata(category: TruthCategory): TruthCategoryMetadata {
    // Every category is present in the constant table; this fallback is only
    // for runtime data imported from JavaScript rather than TypeScript.
    const metadata = TRUTH_CATEGORY_METADATA.find((entry) => entry.category === category);
    if (!metadata) {
        throw new Error(`Unknown Truth category: ${category}`);
    }
    return metadata;
}

/** Difficulty bands for non-coding categories are deliberately simple. */
export function truthDifficultyFor(index: number): TruthDifficulty {
    if (index <= 25) return 'Easy';
    if (index <= 40) return 'Medium';
    return 'Hard';
}

/** Coding bands mirror the dashboard's 12 Easy / 15 Medium / 23 Hard layout. */
export function truthCodingDifficulty(id: number): TruthDifficulty {
    if (id >= 51 && id <= 62) return 'Easy';
    if (id >= 63 && id <= 77) return 'Medium';
    return 'Hard';
}
