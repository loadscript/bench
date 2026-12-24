// dashboard/truth/catalog.ts — normalize injected plugin tasks and suite metadata.
//
// Core owns task and suite definitions. This module only adapts their public
// shapes into the board's string-ID view model, and removes categories that
// are not represented by the actual injected task subset.
import { isNumber, isString } from '@presource/core';
import type { TruthSuiteMetadata } from '../../truth/types';
import type {
    TruthCatalog,
    TruthCategoryView,
    TruthTaskView,
} from './types';

export type TruthTaskInput = Omit<TruthTaskView, 'id'> & { id: string | number };
type UnknownRecord = Record<string, unknown>;

interface CategoryDescriptor {
    id: string;
    title: string;
    section: string;
    order: number;
    sequence: number;
}

interface MutableCategory extends TruthCategoryView {
    tasks: TruthTaskView[];
    sequence: number;
    sortOrder: number;
}

const asRecord = (value: unknown): UnknownRecord | undefined =>
    typeof value === 'object' && value !== null ? (value as UnknownRecord) : undefined;

const text = (value: unknown): string | undefined =>
    isString(value) && value.trim().length > 0 ? value.trim() : undefined;

const finite = (value: unknown): number | undefined =>
    isNumber(value) && Number.isFinite(value) ? value : undefined;

// IDs are stable opaque strings: trim only to detect emptiness, never to
// rename an injected ID (runner results must match it byte-for-byte).
const identifier = (value: unknown): string | undefined =>
    isString(value) && value.length > 0 ? value : undefined;

// Known plugin labels are presentation aliases only. Unknown IDs are
// humanized and still appear, so adding a category never requires a board edit.
const CATEGORY_TITLES: Record<string, string> = {
    math: 'Math',
    english: 'English',
    science: 'Science',
    instruction: 'Instructions',
    instructions: 'Instructions',
    'tool usage': 'Tool Usage',
    tools: 'Tool Usage',
    javascript: 'JavaScript',
    typescript: 'TypeScript',
    python: 'Python',
    rust: 'Rust',
    java: 'Java',
};

const categoryTitle = (id: string): string => {
    const normalized = id.toLowerCase().replace(/[-_]+/g, ' ').trim();
    const known = CATEGORY_TITLES[normalized];
    if (known) return known;
    const words = normalized.split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'Uncategorized';
    return words
        .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
        .join(' ');
};

// Older generated tasks used "Category · Section" in sectionLabel. New suite
// descriptors provide section directly; both forms normalize to the latter.
const sectionFromLabel = (label: string | undefined): string | undefined => {
    if (!label) return undefined;
    const parts = label.split('·');
    return (parts.length > 1 ? parts[parts.length - 1] : parts[0]).trim() || undefined;
};

const descriptorList = (suite: TruthSuiteMetadata | undefined): CategoryDescriptor[] => {
    const raw = asRecord(suite)?.categories;
    if (!Array.isArray(raw)) return [];
    return raw
        .map((value, sequence): CategoryDescriptor | undefined => {
            const record = asRecord(value);
            if (!record) return undefined;
            // New descriptors use id/title/section/order. The category and
            // sectionLabel aliases keep transitional injected suites usable.
            const id = text(record.id) ?? text(record.category);
            if (!id) return undefined;
            const title = text(record.title) ?? text(record.label) ?? categoryTitle(id);
            const section =
                sectionFromLabel(text(record.section)) ??
                sectionFromLabel(text(record.sectionLabel)) ??
                text(record.sourceLabel) ??
                title;
            const order = finite(record.order) ?? finite(record.deterministicOrder) ?? sequence;
            return { id, title, section, order, sequence };
        })
        .filter((entry): entry is CategoryDescriptor => entry !== undefined)
        .sort((left, right) => left.order - right.order || left.sequence - right.sequence);
};

const descriptorFor = (
    descriptors: readonly CategoryDescriptor[],
    categoryId: string,
): CategoryDescriptor | undefined => {
    const normalized = categoryId.toLowerCase();
    return descriptors.find((entry) => entry.id.toLowerCase() === normalized);
};

/** Normalize one core task without changing the core object or its grader. */
const normalizeTask = (
    task: TruthTaskInput,
    index: number,
    descriptors: readonly CategoryDescriptor[],
): TruthTaskView => {
    const record = asRecord(task) ?? {};
    const rawId =
        identifier(record.id) ??
        identifier(record.questionId) ??
        (task.id === undefined || task.id === null ? '' : String(task.id));
    const id = rawId || `question-${index + 1}`;
    const rawCategory =
        text(record.category) ??
        text(record.categoryId) ??
        text(record.language) ??
        'uncategorized';
    const descriptor = descriptorFor(descriptors, rawCategory);
    const category = descriptor?.id ?? rawCategory;
    const title =
        descriptor?.title ??
        text(record.categoryTitle) ??
        categoryTitle(category);
    const section =
        descriptor?.section ??
        sectionFromLabel(text(record.section)) ??
        sectionFromLabel(text(record.sectionLabel)) ??
        title;
    const normalized: TruthTaskView = {
        ...task,
        id,
        title: text(record.title) ?? `Question ${index + 1}`,
        category,
        categoryTitle: title,
        section,
        sectionLabel: section,
    };
    if (text(record.difficulty)) normalized.difficulty = text(record.difficulty);
    if (isString(record.prompt)) normalized.prompt = record.prompt;
    return normalized;
};

/**
 * Build the board's only catalog representation. Task order remains the
 * runner/injection order; category order comes from suite descriptors and is
 * restricted to categories that actually occur in this task subset.
 */
export function buildTruthCatalog(
    tasks: readonly TruthTaskInput[],
    suite?: TruthSuiteMetadata,
): TruthCatalog {
    const descriptors = descriptorList(suite);
    const normalizedTasks = tasks.map((task, index) => normalizeTask(task, index, descriptors));
    const taskById = new Map<string, TruthTaskView>();
    const taskIndex = new Map<string, number>();
    const categoryByTaskId = new Map<string, string>();
    const represented = new Map<string, MutableCategory>();

    normalizedTasks.forEach((task, index) => {
        taskById.set(task.id, task);
        taskIndex.set(task.id, index);
        categoryByTaskId.set(task.id, task.category);
        let category = represented.get(task.category);
        if (!category) {
            const descriptor = descriptorFor(descriptors, task.category);
            category = {
                id: task.category,
                key: task.category,
                title: task.categoryTitle ?? categoryTitle(task.category),
                label: task.categoryTitle ?? categoryTitle(task.category),
                section: task.section ?? task.sectionLabel ?? task.categoryTitle ?? task.category,
                order: descriptor?.order ?? Number.MAX_SAFE_INTEGER,
                sortOrder: descriptor?.order ?? Number.MAX_SAFE_INTEGER,
                sequence: descriptor?.sequence ?? represented.size,
                tasks: [],
            };
            represented.set(task.category, category);
        }
        category.tasks.push(task);
    });

    const categories = [...represented.values()]
        .sort(
            (left, right) =>
                left.sortOrder - right.sortOrder || left.sequence - right.sequence,
        )
        .map((category) => ({
            id: category.id,
            key: category.key,
            title: category.title,
            label: category.label,
            section: category.section,
            // Unknown plugin categories retain first-appearance order after
            // all descriptor-ordered categories.
            order: category.sortOrder === Number.MAX_SAFE_INTEGER ? category.sequence : category.order,
            tasks: category.tasks,
        }));

    return {
        tasks: normalizedTasks,
        categories,
        taskById,
        taskIndex,
        categoryByTaskId,
    };
}
