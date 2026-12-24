// dashboard/truth/types.ts — presentational contracts for the Truth board.
//
// The board deliberately knows nothing about providers or execution. Integrators
// convert their task/result records into these view models before rendering.

// The suite is a fixed 200-question instrument. Keeping the total here prevents
// callers from accidentally changing the accuracy denominator per model.
export const TRUTH_SUITE_TOTAL = 200;
export const TRUTH_CATEGORY_SIZE = 50;

// Every matrix cell and recent-result marker uses the same state vocabulary.
// `error` is intentionally separate from `incorrect`: an execution failure is
// not a wrong model answer and must remain distinguishable in the UI.
export type TruthCellState = 'pending' | 'running' | 'correct' | 'incorrect' | 'limit' | 'error';
export type TruthResultState = TruthCellState;
export type TruthRunStatus = 'idle' | 'running' | 'complete' | 'stopped' | 'error';

// A task is addressed by its one-based suite ordinal (1…200). Optional display
// metadata lets an integrator render partially loaded task catalogs without
// making the board depend on a particular task-generation implementation.
export interface TruthTaskView {
    id: number;
    title: string;
    category?: string;
    sectionLabel?: string;
    difficulty?: string;
}

// Model view data is intentionally flat so a provider adapter can populate it
// without UI-specific wrappers. The canonical fields are the long names; the
// shorter aliases make the view convenient for existing bench adapters while
// all still resolve to the same presentational values.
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
    /** True when any cumulative token total includes a streamed estimate. */
    tokenEstimate?: boolean;
    currentTokenEstimate?: boolean;
    currentQuestionStatus?: string;
    currentStatus?: string;
    status?: string;
    /** The model's own in-flight suite position; never shared between rows. */
    activeTaskId?: number;
    /** Last started/completed position, retained after a run settles. */
    lastTaskId?: number;
    /** Monotonic activity order used by the asynchronous header policy. */
    lastActivity?: number;
    correctCount?: number;
    correct?: number;
    // Accuracy is an optional adapter hint. The board derives the displayed
    // percentage from correctCount / 200, so a different denominator cannot
    // silently change the suite semantics.
    accuracy?: number;
    recentResults?: readonly TruthResultState[];
    recent?: readonly TruthResultState[];
    // cells/results/taskResults are equivalent 200-entry task-indexed arrays.
    // A 201-entry array may use direct one-based ordinals; a 200-entry array
    // uses the conventional zero-based array positions.
    cells?: readonly TruthCellState[] | Record<number, TruthCellState>;
    results?: readonly TruthCellState[] | Record<number, TruthCellState>;
    taskResults?: readonly TruthCellState[] | Record<number, TruthCellState>;
    taskStates?: readonly TruthCellState[] | Record<number, TruthCellState>;
}

// The selection payload gives a later answer-inspection panel everything it
// needs without requiring that panel to understand the board's internal layout.
export interface TruthResultSelection {
    modelId: string;
    taskId: number;
    model: TruthModelView;
    task: TruthTaskView;
    state: TruthCellState;
    category: string;
}

export interface TruthBoardProps {
    tasks?: readonly TruthTaskView[];
    models?: readonly TruthModelView[];
    // subtitle is the simplest integration hook. suiteLabel/modelLabel can be
    // used independently when the header should show both sides of the run.
    subtitle?: string;
    suiteLabel?: string;
    modelLabel?: string;
    suiteSubtitle?: string;
    modelSubtitle?: string;
    // currentTask accepts either a task view or its one-based numeric id.
    currentTask?: TruthTaskView | number | null;
    currentTaskId?: number;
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
