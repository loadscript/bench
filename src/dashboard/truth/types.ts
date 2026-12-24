// dashboard/truth/types.ts — presentational contracts for the Truth board.
//
// The board knows nothing about providers or execution. Integrators convert
// their task/result records into these view models before rendering. Task IDs
// are strings throughout this surface so injected plugin catalogs never have
// to preserve the old generated-suite ordinals.

import type { TruthSuiteMetadata } from '../../truth/types';
import { TRUTH_SUITE } from '../../truth/tasks';

// Deprecated adapter constants. The board never uses these values for layout,
// accuracy, or progress; those values come from the injected catalog instead.
/** @deprecated Use the injected catalog's task count. */
export const TRUTH_SUITE_TOTAL = TRUTH_SUITE.taskCount;
/** @deprecated Use each discovered category's task count. */
export const TRUTH_CATEGORY_SIZE = TRUTH_SUITE.categories.reduce(
    (maximum, category) => Math.max(maximum, category.count ?? 0),
    0,
);

// Every matrix cell and recent-result marker uses the same state vocabulary.
// `error` is intentionally separate from `incorrect`: an execution failure is
// not a wrong model answer and must remain distinguishable in the UI.
export type TruthCellState = 'pending' | 'running' | 'correct' | 'incorrect' | 'limit' | 'error';
export type TruthResultState = TruthCellState;
export type TruthRunStatus = 'idle' | 'running' | 'complete' | 'stopped' | 'error';

/** A dashboard-only normalized task view; core task definitions stay in truth/types. */
export interface TruthTaskView {
    id: string;
    title: string;
    /** Stable category ID supplied by the plugin/suite metadata. */
    category: string;
    /** Display title resolved from the category descriptor. */
    categoryTitle?: string;
    section?: string;
    sectionLabel?: string;
    difficulty?: string;
    prompt?: string;
}

/** One represented category, with tasks in their original loaded order. */
export interface TruthCategoryView {
    id: string;
    key: string;
    title: string;
    label: string;
    section: string;
    order: number;
    tasks: readonly TruthTaskView[];
}

/** The single normalized catalog shared by headers, progress, and result cards. */
export interface TruthCatalog {
    tasks: readonly TruthTaskView[];
    categories: readonly TruthCategoryView[];
    taskById: ReadonlyMap<string, TruthTaskView>;
    taskIndex: ReadonlyMap<string, number>;
    categoryByTaskId: ReadonlyMap<string, string>;
}

// Model view data is intentionally flat so a provider adapter can populate it
// without UI-specific wrappers. The shorter aliases make the view convenient
// for existing bench adapters while all resolve to the same presentational values.
export interface TruthModelView {
    id: string;
    label: string;
    accentColor?: string;
    accent?: string;
    color?: string;
    cumulativeCompletionTokens?: number;
    cumulativeTokens?: number;
    cumulativeOutputTokens?: number;
    completionTokens?: number;
    currentQuestionTokens?: number;
    currentQuestionOutputTokens?: number;
    questionTokens?: number;
    currentTokens?: number;
    /** Duration of the question whose tokens are shown in this column. */
    currentQuestionDurationMs?: number;
    /** True when any cumulative token total includes a streamed estimate. */
    tokenEstimate?: boolean;
    currentTokenEstimate?: boolean;
    currentQuestionStatus?: string;
    currentStatus?: string;
    status?: string;
    /** The model's own in-flight task ID; never shared between rows. */
    activeTaskId?: string | number;
    /** Last started/completed task ID, retained after a run settles. */
    lastTaskId?: string | number;
    /** Monotonic activity order used by the asynchronous header policy. */
    lastActivity?: number;
    /** Final wall time when elapsedIsFinal is true; otherwise recorded sum. */
    elapsedMs?: number;
    /** Distinguishes runner wall time from completed-question duration sum. */
    elapsedIsFinal?: boolean;
    /** Sum of completed question durations, keyed by category ID. */
    categoryElapsedMs?: Record<string, number>;
    /** Per-question elapsed records keyed by stable task ID. */
    taskElapsedMs?: Record<string, number>;
    /** Alias for adapters that call question records rather than tasks. */
    questionElapsedMs?: Record<string, number>;
    /** Per-model lifecycle, independent of the overall run status. */
    modelStatus?: TruthRunStatus;
    correctCount?: number;
    correct?: number;
    /** Optional adapter hint; the board derives the displayed ratio itself. */
    accuracy?: number;
    recentResults?: readonly TruthResultState[];
    recent?: readonly TruthResultState[];
    // Arrays use loaded task order. Records use stable string task IDs; numeric
    // record keys are also accepted for older adapters and coerce to strings.
    cells?: readonly TruthCellState[] | Record<string, TruthCellState>;
    results?: readonly TruthCellState[] | Record<string, TruthCellState>;
    taskResults?: readonly TruthCellState[] | Record<string, TruthCellState>;
    taskStates?: readonly TruthCellState[] | Record<string, TruthCellState>;
}

// The selection payload gives a later answer-inspection panel everything it
// needs without requiring that panel to understand the board's internal layout.
export interface TruthResultSelection {
    modelId: string;
    taskId: string;
    model: TruthModelView;
    task: TruthTaskView;
    state: TruthCellState;
    category: string;
}

export interface TruthBoardProps {
    tasks?: readonly TruthTaskView[];
    /** Suite metadata supplies category titles, sections, and deterministic order. */
    suite?: TruthSuiteMetadata;
    /** A pre-normalized catalog can be shared by the live dashboard host. */
    catalog?: TruthCatalog;
    models?: readonly TruthModelView[];
    // subtitle is the simplest integration hook. suiteLabel/modelLabel can be
    // used independently when the header should show both sides of the run.
    subtitle?: string;
    suiteLabel?: string;
    modelLabel?: string;
    suiteSubtitle?: string;
    modelSubtitle?: string;
    // currentTask accepts a task view or stable string ID. Numeric ordinals
    // remain accepted only as a migration aid for external adapters.
    currentTask?: TruthTaskView | string | number | null;
    currentTaskId?: string | number;
    /** One-based loaded-order ordinal, retained for adapter compatibility. */
    currentQuestion?: number;
    currentQuestionOrdinal?: number;
    runStatus?: TruthRunStatus;
    // status is accepted as a concise alias for runStatus.
    status?: TruthRunStatus;
    onRun?: () => void;
    /** Keeps Run visible but disabled when no loaded model is selected. */
    runDisabled?: boolean;
    runDisabledReason?: string;
    onStop?: () => void;
    onSettings?: () => void;
    onSelectResult?: (selection: TruthResultSelection) => void;
}
