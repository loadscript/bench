import { isNumber, isObject, isString } from '@presource/core';
import { AGENTIC_BENCHMARK_NAME } from './branding';
import { validateTruthTaskCollection } from './validate-core';
import type {
    TruthCategoryMetadata,
    TruthCategoryPlugin,
    TruthGradeFunction,
    TruthGrader,
    TruthQuestionDefinition,
    TruthSuiteMetadata,
    TruthTask,
} from './types';

// Literal eager globs are intentional: Vite discovers category index files and
// standalone *.question.ts drop-ins at build time, without a central registry.
// Tests, helpers, README files, and discovery modules do not match these globs.
export const QUESTION_CATEGORY_MODULES = import.meta.glob('../questions/*/index.ts', {
    eager: true,
}) as Record<string, unknown>;
export const QUESTIONSTANDALONE_MODULES = import.meta.glob('../questions/*/*.question.ts', {
    eager: true,
}) as Record<string, unknown>;
// Correctly spaced alias for new integrations; retain the original name for
// the initial plugin contract.
export const QUESTION_STANDALONE_MODULES = QUESTIONSTANDALONE_MODULES;

export interface TruthDiscoveredSuite {
    plugins: readonly TruthCategoryPlugin[];
    suite: TruthSuiteMetadata;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    // Vite module namespace objects have a null prototype and are not plain
    // objects according to @presource/core's isObject helper.
    isObject(value) || (
        value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
        && Object.getPrototypeOf(value) === null
    );

const text = (value: unknown): string | undefined =>
    isString(value) && value.trim().length > 0 ? value.trim() : undefined;

const finiteOrder = (value: unknown): number =>
    isNumber(value) && Number.isFinite(value) ? value : 0;

const compareText = (left: string, right: string): number =>
    left < right ? -1 : left > right ? 1 : 0;

const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

const titleFromId = (id: string): string =>
    id
        .split(/[-_]/)
        .filter(Boolean)
        .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
        .join(' ') || 'Questions';

const folderFromPath = (path: string): string => {
    const normalized = path.replace(/\\/g, '/');
    // Standalone grouping also calls this helper with an already-derived ID.
    if (!normalized.includes('/')) return normalized || 'questions';
    const parts = normalized.split('/');
    return parts.length > 1 ? parts[parts.length - 2] ?? 'questions' : 'questions';
};

// A module may use a default export or named category/plugin/question exports.
// Deduplicate the default + named forms emitted by the bundled plugins.
const moduleCandidates = (module: unknown): unknown[] => {
    if (!isRecord(module)) return [module];
    const candidates: unknown[] = [
        module.default,
        module.category,
        module.plugin,
        module.question,
        module.questions,
        ...Object.values(module),
    ];
    return [...new Set(candidates.filter((candidate) => candidate !== undefined && candidate !== null))];
};

// Reconcile a category with separately exported arrays without hiding malformed
// or duplicate entries. The same question object re-exported by another array is
// redundant; repeated objects within one array and different objects with the
// same ID remain in the combined list for unique-ID validation to reject.
const mergeNamedQuestionArrays = (
    categoryQuestions: readonly TruthQuestionDefinition[],
    namedArrays: readonly (readonly TruthQuestionDefinition[])[],
): TruthQuestionDefinition[] => {
    const merged = [...categoryQuestions];
    const earlier = new Set<unknown>(categoryQuestions);
    for (const entries of namedArrays) {
        const seenInArray = new Set<unknown>();
        const additions = entries.filter((entry) => {
            if (seenInArray.has(entry)) return true;
            seenInArray.add(entry);
            return !earlier.has(entry);
        });
        merged.push(...additions);
        for (const entry of entries) earlier.add(entry);
    }
    return merged;
};

// Category-like records remain candidates even when questions is malformed so
// discovery reports the error instead of silently ignoring the export.
const isCategoryCandidate = (value: unknown): value is TruthCategoryPlugin =>
    isRecord(value) && ('id' in value || 'title' in value || 'section' in value);

const fallbackCategory = (path: string): TruthCategoryPlugin => {
    const id = folderFromPath(path);
    const title = titleFromId(id);
    return {
        id,
        title,
        section: title,
        order: 0,
        questions: [],
    };
};

const metadataFor = (
    plugin: TruthCategoryPlugin,
    tasks: readonly TruthTask[],
): TruthCategoryMetadata => ({
    id: plugin.id,
    category: plugin.id,
    title: plugin.title,
    section: plugin.section,
    sectionLabel: plugin.sectionLabel ?? plugin.section,
    order: plugin.order,
    sourceLabel: plugin.sourceLabel ?? 'Original generated',
    ...(tasks.length > 0
        ? { startId: tasks[0]?.id, endId: tasks[tasks.length - 1]?.id }
        : {}),
    count: tasks.length,
    description: plugin.description ?? `${plugin.title} plugin questions.`,
    ...(plugin.language ? { language: plugin.language } : {}),
    ...(plugin.runtime ? { runtime: plugin.runtime } : {}),
});

const normalizeGrader = (
    question: TruthQuestionDefinition,
): TruthGrader => {
    // A custom callback can close over answers that JSON cannot inspect. Retain
    // the raw shorthand as grader metadata without changing callback behavior.
    const preserveExpectedAnswer = (grader: TruthGrader): TruthGrader => {
        if (question.answer === undefined) return grader;
        if (typeof grader === 'function') {
            return { type: 'custom', grade: grader, expectedAnswers: question.answer };
        }
        if (grader.type === 'custom' && grader.expectedAnswers === undefined) {
            return { ...grader, expectedAnswers: question.answer };
        }
        return grader;
    };
    if (typeof question.grader === 'function') {
        return preserveExpectedAnswer({ type: 'custom', grade: question.grader as TruthGradeFunction });
    }
    if (question.grader) return preserveExpectedAnswer(question.grader);
    if (question.answer !== undefined) return { type: 'exact', answer: question.answer };
    throw new Error(`Question “${question.title}” needs a grader, custom grade function, or answer.`);
};

const normalizeQuestion = (
    raw: unknown,
    plugin: TruthCategoryPlugin,
    index: number,
): TruthTask => {
    if (!isRecord(raw) || !isString(raw.title) || !isString(raw.prompt)) {
        throw new Error(`Category “${plugin.id}” question ${index + 1} needs a title and prompt.`);
    }
    const value = raw as unknown as TruthQuestionDefinition;
    if (value.category !== undefined && text(value.category) === undefined) {
        throw new Error(`Question “${value.title}” has an invalid category.`);
    }
    const category = text(value.category) ?? plugin.id;
    if (category !== plugin.id) {
        throw new Error(`Question “${value.title}” category ${category} does not match plugin ${plugin.id}.`);
    }
    let suppliedId: string | undefined;
    if (value.id !== undefined) {
        if (isString(value.id) && text(value.id)) suppliedId = text(value.id);
        else if (isNumber(value.id) && Number.isFinite(value.id)) suppliedId = String(value.id);
        else throw new Error(`Question “${value.title}” needs a non-empty string or finite numeric ID.`);
    }
    const id = suppliedId ?? `${plugin.id}-${String(index + 1).padStart(3, '0')}`;
    if (value.order !== undefined && (!isNumber(value.order) || !Number.isFinite(value.order))) {
        throw new Error(`Question “${value.title}” order must be finite.`);
    }
    if (value.sectionLabel !== undefined && text(value.sectionLabel) === undefined) {
        throw new Error(`Question “${value.title}” sectionLabel must be a non-empty string.`);
    }
    const sectionLabel = text(value.sectionLabel) ?? text(plugin.sectionLabel) ?? plugin.section;
    return {
        id,
        sectionLabel,
        title: value.title,
        prompt: value.prompt,
        difficulty: value.difficulty ?? 'Medium',
        category: plugin.id,
        questionId: id,
        ...(value.legacyId !== undefined ? { legacyId: value.legacyId } : {}),
        grader: normalizeGrader(value),
        ...(value.language ? { language: value.language } : plugin.language ? { language: plugin.language } : {}),
        ...(value.execution
            ? { execution: value.execution }
            : plugin.runtime === 'javascript' || plugin.runtime === 'typescript'
              ? { execution: 'executed' as const }
              : plugin.runtime === 'none'
                ? { execution: 'plugin' as const }
                : {}),
        ...(value.turns ? { turns: value.turns } : {}),
        ...(value.tools ? { tools: value.tools } : {}),
        ...(value.maxTurns !== undefined ? { maxTurns: value.maxTurns } : {}),
        ...(value.maxModelCalls !== undefined ? { maxModelCalls: value.maxModelCalls } : {}),
        ...(value.maxToolCalls !== undefined ? { maxToolCalls: value.maxToolCalls } : {}),
        ...(value.multiTurn !== undefined ? { multiTurn: value.multiTurn } : {}),
    };
};

/** Normalize, validate, and deterministically order raw category plugins. */
export function normalizeQuestionPlugins(
    plugins: readonly TruthCategoryPlugin[],
    modulePaths: readonly string[] = [],
): TruthCategoryPlugin[] {
    if (!Array.isArray(plugins)) throw new Error('Question plugins must be an array.');
    const categories: Array<{
        plugin: TruthCategoryPlugin;
        questions: Array<{ task: TruthTask; order?: number; index: number }>;
    }> = [];
    const categoryIds = new Set<string>();
    const questionIds = new Set<string>();

    for (const [pluginIndex, raw] of plugins.entries()) {
        const sourcePath = modulePaths[pluginIndex];
        try {
            if (!isRecord(raw) || !text(raw.id) || !text(raw.title) || !Array.isArray(raw.questions)) {
                throw new Error(`Question plugin ${pluginIndex + 1} needs id, title, and a questions array.`);
            }
            if (raw.order !== undefined && (!isNumber(raw.order) || !Number.isFinite(raw.order))) {
                throw new Error(`Question plugin “${text(raw.id)}” order must be finite.`);
            }
            const plugin = raw as unknown as TruthCategoryPlugin;
            const id = text(plugin.id) as string;
            if (categoryIds.has(id)) throw new Error(`Duplicate question category ID: ${id}.`);
            categoryIds.add(id);
            const section = text(plugin.section) ?? text(plugin.sectionLabel) ?? plugin.title;
            const normalizedPlugin: TruthCategoryPlugin = {
                ...plugin,
                id,
                title: text(plugin.title) as string,
                section,
                sectionLabel: text(plugin.sectionLabel) ?? section,
                order: finiteOrder(plugin.order),
                questions: [],
            };
            const questions = plugin.questions.map((question, index) => ({
                task: normalizeQuestion(question, normalizedPlugin, index),
                order: isRecord(question) && isNumber(question.order) ? question.order : undefined,
                index,
            }));
            // Authored order is stable when no explicit question order is present;
            // explicit orders provide deterministic drop-in ordering.
            questions.sort((left, right) =>
                left.order !== undefined || right.order !== undefined
                    ? finiteOrder(left.order) - finiteOrder(right.order) || left.index - right.index
                    : left.index - right.index,
            );
            for (const { task } of questions) {
                const id = String(task.id);
                if (questionIds.has(id)) throw new Error(`Duplicate question ID: ${id}.`);
                questionIds.add(id);
            }
            normalizedPlugin.questions = questions.map(({ task }) => task);
            const tasks = normalizedPlugin.questions as unknown as TruthTask[];
            // Discovery-time validation uses the same grader/category rules as
            // the public validator, but retains the originating module path.
            const validation = validateTruthTaskCollection(tasks, [metadataFor(normalizedPlugin, tasks)]);
            if (!validation.valid) throw new Error(validation.errors.join(' '));
            categories.push({ plugin: normalizedPlugin, questions });
        } catch (error) {
            if (!sourcePath) throw error;
            throw new Error(`Invalid question plugin “${sourcePath}”: ${errorMessage(error)}`);
        }
    }

    categories.sort((left, right) =>
        left.plugin.order - right.plugin.order || compareText(left.plugin.id, right.plugin.id),
    );
    return categories.map(({ plugin }) => plugin);
}

/** Build a suite with dynamic counts and ordered category descriptors. */
export function createTruthSuiteFromPlugins(
    plugins: readonly TruthCategoryPlugin[],
): TruthSuiteMetadata {
    const normalized = normalizeQuestionPlugins(plugins);
    const categories = normalized.map((plugin) =>
        metadataFor(plugin, plugin.questions as unknown as readonly TruthTask[]),
    );
    const tasks = normalized
        .flatMap((plugin) => plugin.questions as unknown as TruthTask[])
        .map((task, index): TruthTask => ({
            ...task,
            questionId: task.questionId ?? String(task.id),
            ordinal: index + 1,
        }));
    return {
        name: AGENTIC_BENCHMARK_NAME,
        taskCount: tasks.length,
        questionCount: tasks.length,
        tasks,
        categories,
        provenance: 'Original deterministic plugin-authored questions; no upstream benchmark rows are copied. Science items are not GPQA rows or GPQA-level. JavaScript executes locally; TypeScript uses its JavaScript-compatible subset. Python, Rust, and Java seed questions use exact known-answer code-comprehension grading and are not executed; their function-authoring tasks require a real plugin evaluator.',
        officialTruth200: false,
        liveCodeBenchCompatible: false,
        comparableScores: false,
    };
}

/** Discover category and standalone modules, then normalize them as one suite. */
export function discoverTruthSuite(
    categoryModules: Record<string, unknown> = QUESTION_CATEGORY_MODULES,
    standaloneModules: Record<string, unknown> = QUESTIONSTANDALONE_MODULES,
): TruthDiscoveredSuite {
    const plugins: TruthCategoryPlugin[] = [];
    const pluginPaths: string[] = [];
    const standaloneByCategory = new Map<string, { questions: TruthQuestionDefinition[]; paths: string[] }>();

    for (const path of Object.keys(categoryModules).sort(compareText)) {
        const fallback = fallbackCategory(path);
        const candidates = moduleCandidates(categoryModules[path]);
        const categories = candidates.filter(isCategoryCandidate);
        const questionArrays = candidates.filter(Array.isArray);
        if (categories.length === 0 && questionArrays.length === 0) {
            throw new Error(`Invalid question plugin “${path}”: no category plugin or questions array was exported.`);
        }

        // A category's own questions array may also be exported under another
        // name. Identity deduplication prevents that redundant form from being
        // appended twice; distinct arrays are additional authored questions.
        const additionalQuestionArrays = questionArrays.filter((questions) =>
            !categories.some((category) => category.questions === questions),
        );
        // A named questions export is validated even when a category export is
        // also present. Valid + malformed entries reject the entire module.
        for (const questions of questionArrays) {
            // Validate a redundant named array against its owning category when
            // possible; folder fallback IDs must not reject a valid custom ID.
            const owner = categories.find((category) => category.questions === questions) ?? categories[0];
            const base = owner
                ? { ...fallback, ...owner, id: owner.id, title: owner.title }
                : fallback;
            normalizeQuestionPlugins(
                [{ ...base, questions: questions as TruthQuestionDefinition[] }],
                [path],
            );
        }

        if (categories.length > 1 && additionalQuestionArrays.length > 0) {
            throw new Error(
                `Invalid question plugin “${path}”: named questions arrays are ambiguous with multiple category exports; attach them to one category.`,
            );
        }

        if (categories.length > 0) {
            for (const category of categories) {
                // With one unambiguous category, retain every distinct named
                // array. Final normalization validates the combined list, so
                // duplicate IDs reject instead of silently dropping entries.
                const questions = categories.length === 1
                    && additionalQuestionArrays.length > 0
                    && Array.isArray(category.questions)
                    ? mergeNamedQuestionArrays(
                        category.questions,
                        additionalQuestionArrays as TruthQuestionDefinition[][],
                    )
                    : category.questions;
                plugins.push({
                    ...fallback,
                    ...category,
                    // Required category fields must not be silently filled from
                    // the folder fallback when a category export is malformed.
                    id: category.id,
                    title: category.title,
                    questions,
                });
                pluginPaths.push(path);
            }
            continue;
        }

        const questions = questionArrays.flatMap((entries) => entries) as TruthQuestionDefinition[];
        plugins.push({ ...fallback, questions });
        pluginPaths.push(path);
    }

    for (const path of Object.keys(standaloneModules).sort(compareText)) {
        const categoryId = folderFromPath(path);
        const candidates = moduleCandidates(standaloneModules[path]);
        if (candidates.length === 0) {
            throw new Error(`Invalid standalone question plugin “${path}”: no question export was found.`);
        }
        for (const [candidateIndex, candidate] of candidates.entries()) {
            const entries = Array.isArray(candidate) ? candidate : [candidate];
            for (const [entryIndex, value] of entries.entries()) {
                if (!isRecord(value) || !isString(value.title) || !isString(value.prompt)) {
                    throw new Error(
                        `Invalid standalone question plugin “${path}”: export ${candidateIndex + 1} entry ${entryIndex + 1} needs a title and prompt.`,
                    );
                }
            }
            const questions = entries as TruthQuestionDefinition[];
            const list = standaloneByCategory.get(categoryId) ?? { questions: [], paths: [] };
            list.questions.push(...questions);
            list.paths.push(path);
            standaloneByCategory.set(categoryId, list);
        }
    }

    for (const [categoryId, standalone] of standaloneByCategory) {
        const existingIndex = plugins.findIndex((plugin) => plugin.id === categoryId);
        if (existingIndex >= 0) {
            const existing = plugins[existingIndex];
            if (!existing) continue;
            existing.questions = [...existing.questions, ...standalone.questions];
            pluginPaths[existingIndex] = [...new Set([...(pluginPaths[existingIndex] ?? []), ...standalone.paths])].join(' + ');
        } else {
            plugins.push({ ...fallbackCategory(categoryId), questions: standalone.questions });
            pluginPaths.push(standalone.paths.join(' + '));
        }
    }

    const normalized = normalizeQuestionPlugins(plugins, pluginPaths);
    const suite = createTruthSuiteFromPlugins(normalized);
    // Discovery sorts categories by display order, so resolve source paths by
    // stable category ID rather than by the original glob traversal position.
    const sourcePathByCategory = new Map(
        plugins.map((plugin, index) => [plugin.id, pluginPaths[index]] as const),
    );
    const categories = suite.categories.map((category) => {
        const sourcePath = sourcePathByCategory.get(category.id);
        return sourcePath ? { ...category, sourcePath } : category;
    });
    return { plugins: normalized, suite: { ...suite, categories } };
}

/** Convenience alias for integrations that only need the discovered suite. */
export const discoverQuestionPlugins = (
    categoryModules: Record<string, unknown> = QUESTION_CATEGORY_MODULES,
    standaloneModules: Record<string, unknown> = QUESTIONSTANDALONE_MODULES,
): readonly TruthCategoryPlugin[] => discoverTruthSuite(categoryModules, standaloneModules).plugins;
