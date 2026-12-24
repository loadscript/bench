// dashboard/truth/TruthBoard.tsx — pure React presentation for Truth Benchmark.
//
// The board renders the injected plugin catalog, not a generated-suite range.
// A single normalized catalog drives the header, progress tracks, comparison,
// and one result row per selected model per represented category.
import React from 'react';
import { isNumber, isString } from '@presource/core';
import { styledComponent } from '@presource/react';
import { buildTruthCatalog, type TruthTaskInput } from './catalog';
import { TRUTH_SUITE } from '../../truth/tasks';
import { formatElapsedMs } from './format';
import {
    type TruthBoardProps,
    type TruthCatalog,
    type TruthCellState,
    type TruthCategoryView,
    type TruthModelView,
    type TruthResultSelection,
    type TruthResultState,
    type TruthRunStatus,
    type TruthTaskView,
} from './types';
import './truth-board.css';

// Deprecated export retained for package compatibility, but its values are
// derived from the discovered suite rather than a hard-coded four-category range.
const discoveredOrdinal = (id: string | number): number => {
    const index = TRUTH_SUITE.tasks.findIndex((task) => String(task.id) === String(id));
    return index < 0 ? 0 : index + 1;
};
export const TRUTH_CATEGORIES = TRUTH_SUITE.categories.map((category) => ({
    key: category.id,
    label: category.title,
    start: discoveredOrdinal(category.startId ?? category.id),
    end: discoveredOrdinal(category.endId ?? category.id),
}));
export type TruthCategory = (typeof TRUTH_CATEGORIES)[number];

const DEFAULT_ACCENTS = ['#5eead4', '#93c5fd', '#c4b5fd', '#f0abfc', '#fcd34d'];
const STATE_LABELS: Record<TruthCellState, string> = {
    pending: 'Pending',
    running: 'Running',
    correct: 'Correct',
    incorrect: 'Incorrect',
    limit: 'Limit hit',
    error: 'Execution error',
};
const RUN_LABELS: Record<TruthRunStatus, string> = {
    idle: 'Ready',
    running: 'Running',
    complete: 'Complete',
    stopped: 'Stopped',
    error: 'Error',
};
const TOKEN_FORMATTER = new Intl.NumberFormat('en-US');

// ── Layout primitives ────────────────────────────────────────────────────────
// Large sections use styledComponent; the companion stylesheet owns compact
// cell and responsive details. No layout is tied to a fixed category count.
const BoardShell = styledComponent('main', {
    minHeight: '100vh',
    display: 'flex',
    boxSizing: 'border-box',
    background: '#090d10',
    color: '#f3f7f8',
    padding: 32,
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
});
const BoardContent = styledComponent('div', {
    flex: 1,
    width: '100%',
    minHeight: 0,
    maxWidth: 1680,
    margin: '0 auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 26,
});
const HeaderBar = styledComponent('header', {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 22,
    width: '100%',
});
const HeaderIdentity = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    minWidth: 0,
});
const HeaderActions = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 14,
});
const BrandMark = styledComponent('div', {
    width: 30,
    height: 30,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#5eead4',
});
const BrandTitle = styledComponent('h1', {
    margin: 0,
    color: '#f7fafb',
    fontSize: 18,
    lineHeight: 1.2,
    fontWeight: 750,
    letterSpacing: '-0.025em',
    whiteSpace: 'nowrap',
});
const HeaderDivider = styledComponent('div', {
    width: 1,
    height: 22,
    flexShrink: 0,
    background: '#354047',
});
const HeaderSubtitle = styledComponent('span', {
    color: '#8b9aa3',
    fontSize: 12,
    lineHeight: 1.4,
    minWidth: 0,
    overflowWrap: 'anywhere',
});
const RunStatus = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    color: '#a7b5bc',
    fontSize: 12,
    fontWeight: 600,
    whiteSpace: 'nowrap',
});
const StatusDot = styledComponent('span', {
    width: 7,
    height: 7,
    flexShrink: 0,
    borderRadius: '50%',
    background: '#5eead4',
});
const QuestionCounter = styledComponent('div', {
    display: 'flex',
    alignItems: 'baseline',
    gap: 5,
    color: '#f4f8f9',
    fontFamily: "'SFMono-Regular', Consolas, 'Liberation Mono', monospace",
    fontSize: 29,
    lineHeight: 1,
    fontWeight: 650,
    letterSpacing: '-0.06em',
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
});
const ActionButton = styledComponent('button', {
    appearance: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 30,
    padding: '5px 10px',
    border: '1px solid #354149',
    borderRadius: 7,
    background: '#111a20',
    color: '#c5d0d5',
    fontFamily: 'inherit',
    fontSize: 11,
    lineHeight: 1,
    fontWeight: 600,
    cursor: 'pointer',
});
const ProgressSummary = styledComponent('div', {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 12,
    width: '100%',
    padding: '2px 0 0',
});
const ProgressCategory = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    minWidth: 0,
});
const ProgressTrack = styledComponent<{ count: number }>('div', {
    display: 'grid',
    gridTemplateColumns: ({ count }) => `repeat(${Math.max(1, count)}, minmax(0, 1fr))`,
    gap: 2,
    width: '100%',
    height: 4,
    overflow: 'hidden',
    borderRadius: 2,
    background: '#162127',
});
const TaskHeader = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: '2px 0 0',
});
const Breadcrumb = styledComponent('nav', {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    color: '#87969f',
    fontSize: 12,
    lineHeight: 1.4,
});
const TaskTitle = styledComponent('h2', {
    margin: 0,
    maxWidth: 1100,
    color: '#f5f8f9',
    fontSize: 30,
    lineHeight: 1.16,
    letterSpacing: '-0.035em',
    fontWeight: 720,
    overflowWrap: 'anywhere',
});
const PanelHeader = styledComponent('div', {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    padding: '20px 22px 16px',
});
const PanelTitle = styledComponent('h2', {
    margin: 0,
    color: '#f2f6f7',
    fontSize: 15,
    lineHeight: 1.25,
    fontWeight: 650,
    letterSpacing: '-0.015em',
});
const PanelSubtitle = styledComponent('span', {
    display: 'block',
    marginTop: 4,
    color: '#82919a',
    fontSize: 11,
    lineHeight: 1.4,
});
const ComparisonCard = styledComponent('section', {
    overflow: 'hidden',
    border: '1px solid #283036',
    borderRadius: 14,
    background: '#10171c',
    boxShadow: '0 12px 34px rgba(0, 0, 0, 0.12)',
});
const ResultsCard = styledComponent('section', {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    overflow: 'hidden',
    border: '1px solid #283036',
    borderRadius: 14,
    background: '#10171c',
    boxShadow: '0 12px 34px rgba(0, 0, 0, 0.12)',
});
const ResultsScroll = styledComponent('div', {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    overflowX: 'auto',
    padding: '0 20px 20px',
    scrollbarColor: '#35434a #10171c',
    scrollbarWidth: 'thin',
});
const ResultsGrid = styledComponent('div', {
    flex: 1,
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
    gridAutoRows: 'auto',
    alignItems: 'stretch',
    alignContent: 'start',
    gap: 14,
    minWidth: 0,
});
const CategoryGroup = styledComponent('section', {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    padding: 14,
    border: '1px solid #243038',
    borderRadius: 10,
    background: '#0d1419',
});
const CategoryRows = styledComponent('div', {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    marginTop: 13,
});
const ResultModelRow = styledComponent('div', {
    display: 'grid',
    gridTemplateColumns: 'minmax(100px, 0.8fr) minmax(0, 2fr) minmax(120px, 0.9fr)',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
});
const ResultModelLabel = styledComponent('span', {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: '#9aaab2',
    fontSize: 12,
    lineHeight: 1.25,
});
const ResultModelSummary = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 3,
    minWidth: 0,
    color: '#82919a',
    fontSize: 10,
    lineHeight: 1.25,
    textAlign: 'right',
});
const CellTrack = styledComponent<{ count: number }>('div', {
    display: 'grid',
    gridTemplateColumns: ({ count }) => `repeat(${Math.max(1, count)}, minmax(0, 1fr))`,
    gap: 2,
    width: '100%',
    minWidth: 0,
});
const ResultCell = styledComponent('button', {
    appearance: 'none',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    minWidth: 0,
    height: 22,
    margin: 0,
    padding: 0,
    overflow: 'hidden',
    border: '1px solid #26343a',
    borderRadius: 2,
    background: '#111a20',
    color: '#dce8e8',
    fontFamily: "'SFMono-Regular', Consolas, monospace",
    fontSize: 8,
    lineHeight: 1,
    cursor: 'pointer',
});
const DifficultyStrip = styledComponent('div', {
    display: 'flex',
    gap: 8,
    width: '100%',
    marginTop: 14,
});
const DifficultySegment = styledComponent<{ count: number }>('div', {
    flex: ({ count }) => String(Math.max(1, count)),
    minWidth: 0,
    height: 28,
    padding: '4px 6px',
    boxSizing: 'border-box',
    border: '1px solid #2b383e',
    borderRadius: 4,
    background: '#111a20',
    color: '#a7b5bc',
    fontSize: 11,
    lineHeight: 1.15,
    overflow: 'hidden',
});
const RecentList = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    minHeight: 11,
});
const RecentMarker = styledComponent('span', {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 10,
    height: 10,
    flexShrink: 0,
    border: '1px solid #314047',
    borderRadius: '50%',
    background: '#162127',
    color: '#dce8e8',
});
const ModelName = styledComponent<{ accent: string }>('span', {
    display: 'block',
    minWidth: 0,
    color: ({ accent }) => accent,
    fontSize: 13,
    lineHeight: 1.25,
    fontWeight: 650,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
});
const ProgressBar = styledComponent('div', {
    position: 'relative',
    width: '100%',
    height: 6,
    flexShrink: 0,
    borderRadius: 999,
    background: '#223038',
    overflow: 'visible',
});
const ProgressFill = styledComponent<{ progress: string; accent: string }>('div', {
    position: 'relative',
    width: ({ progress }) => progress,
    height: '100%',
    minWidth: 0,
    borderRadius: 999,
    background: ({ accent }) => accent,
});
const ProgressMarker = styledComponent('span', {
    position: 'absolute',
    top: -2,
    right: -1,
    width: 3,
    height: 10,
    borderRadius: 2,
    background: '#e2fff6',
    boxShadow: '0 0 0 1px rgba(9, 13, 16, 0.35)',
});
const EmptyState = styledComponent('div', {
    padding: '28px 22px',
    color: '#82919a',
    fontSize: 12,
    lineHeight: 1.5,
    textAlign: 'center',
});
const VisuallyHidden = styledComponent('span', {
    position: 'absolute',
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: 'hidden',
    clip: 'rect(0, 0, 0, 0)',
    whiteSpace: 'nowrap',
    border: 0,
});

// Button props are widened at the styledComponent boundary because its public
// type intentionally exposes only generic HTML attributes.
type TruthButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { className?: string };
const TruthActionButton = ActionButton as unknown as React.FC<TruthButtonProps>;
const TruthResultCell = ResultCell as unknown as React.FC<TruthButtonProps>;

// ── Data normalization ───────────────────────────────────────────────────────
const normalizeState = (value: unknown): TruthCellState => {
    if (value === 'correct' || value === 'incorrect' || value === 'running' || value === 'pending') return value;
    if (value === 'limit' || value === 'limit_hit' || value === 'limit-hit') return 'limit';
    if (value === 'error' || value === 'execution_error' || value === 'execution-error') return 'error';
    return 'pending';
};
const finiteNumber = (value: unknown): number | undefined =>
    isNumber(value) && Number.isFinite(value) ? value : undefined;
const clamp = (value: number, minimum: number, maximum: number): number =>
    Math.min(maximum, Math.max(minimum, value));
const pendingCells = (catalog: TruthCatalog): TruthCellState[] =>
    Array.from({ length: catalog.tasks.length }, (): TruthCellState => 'pending');

const activeTaskIndexForModel = (model: TruthModelView, catalog: TruthCatalog): number | undefined => {
    if (model.activeTaskId === undefined || model.activeTaskId === null) return undefined;
    const index = catalog.taskIndex.get(String(model.activeTaskId));
    return index !== undefined && index >= 0 ? index : undefined;
};
const taskIndexForId = (catalog: TruthCatalog, id: string | number): number | undefined =>
    catalog.taskIndex.get(String(id));

/** Resolve the asynchronous header from each model's own loaded-order position. */
export const headerTaskForModels = (
    models: readonly TruthModelView[],
    catalog: TruthCatalog,
    runStatus: TruthRunStatus,
): TruthTaskView | undefined => {
    if (runStatus === 'idle') return undefined;
    let earliestActive: number | undefined;
    for (const model of models) {
        const index = activeTaskIndexForModel(model, catalog);
        if (index !== undefined && (earliestActive === undefined || index < earliestActive)) {
            earliestActive = index;
        }
    }
    if (earliestActive !== undefined) return catalog.tasks[earliestActive];

    let latestIndex: number | undefined;
    let latestActivity = -Infinity;
    for (const model of models) {
        if (model.lastTaskId === undefined || model.lastTaskId === null) continue;
        const index = taskIndexForId(catalog, model.lastTaskId);
        if (index === undefined) continue;
        const activity = finiteNumber(model.lastActivity) ?? -1;
        if (latestIndex === undefined || activity > latestActivity) {
            latestIndex = index;
            latestActivity = activity;
        }
    }
    return latestIndex === undefined ? undefined : catalog.tasks[latestIndex];
};

/** @deprecated Use headerTaskForModels with an injected catalog. */
export const headerOrdinalForModels = (
    models: readonly TruthModelView[],
    runStatus: TruthRunStatus,
): number | undefined => {
    if (runStatus === 'idle') return undefined;
    const active = models
        .map((model) => finiteNumber(model.activeTaskId))
        .filter((ordinal): ordinal is number => ordinal !== undefined);
    if (active.length > 0) return Math.min(...active);
    let latest: number | undefined;
    let activity = -Infinity;
    for (const model of models) {
        const ordinal = finiteNumber(model.lastTaskId);
        if (ordinal === undefined) continue;
        const candidateActivity = finiteNumber(model.lastActivity) ?? -1;
        if (latest === undefined || candidateActivity > activity) {
            latest = ordinal;
            activity = candidateActivity;
        }
    }
    return latest;
};

const cellsForModel = (model: TruthModelView, catalog: TruthCatalog): TruthCellState[] => {
    const source = model.cells ?? model.results ?? model.taskResults ?? model.taskStates;
    const cells = pendingCells(catalog);
    if (!source) return cells;
    if (Array.isArray(source)) {
        // A catalog-sized-plus-one array is an explicitly one-based adapter;
        // ordinary arrays always follow the injected loaded order.
        const oneBased = source.length === catalog.tasks.length + 1;
        cells.forEach((_cell, index) => {
            cells[index] = normalizeState(source[oneBased ? index + 1 : index]);
        });
        return cells;
    }
    const record = source as Record<string, TruthCellState>;
    cells.forEach((_cell, index) => {
        const task = catalog.tasks[index];
        cells[index] = normalizeState(
            record[task.id] ?? record[String(index + 1)] ?? record[String(index)],
        );
    });
    return cells;
};

const correctCountForModel = (
    model: TruthModelView,
    cells: readonly TruthCellState[],
    total: number,
): number => {
    if (total <= 0) return 0;
    const supplied = finiteNumber(model.correctCount) ?? finiteNumber(model.correct);
    if (supplied !== undefined) return clamp(Math.trunc(supplied), 0, total);
    const actualCorrect = cells.filter((state) => state === 'correct').length;
    if (actualCorrect > 0 || finiteNumber(model.accuracy) === undefined) return actualCorrect;
    const accuracy = finiteNumber(model.accuracy)!;
    const ratio = accuracy > 1 ? accuracy / 100 : accuracy;
    return clamp(Math.round(ratio * total), 0, total);
};

const recordedElapsedForModel = (model: TruthModelView): number | undefined => {
    const entries = Object.values(model.categoryElapsedMs ?? {});
    const taskEntries = Object.values(model.taskElapsedMs ?? model.questionElapsedMs ?? {});
    const values = entries.length > 0 ? entries : taskEntries;
    if (values.length === 0) return undefined;
    return values.reduce((sum, value) => sum + Math.max(0, finiteNumber(value) ?? 0), 0);
};

const recentForModel = (
    model: TruthModelView,
    cells: readonly TruthCellState[],
): TruthResultState[] => {
    if (cells.length === 0) return [];
    const supplied = model.recentResults ?? model.recent;
    const recent = supplied
        ? supplied.map(normalizeState).slice(0, 7)
        : cells.filter((state) => state !== 'pending').slice(-7);
    return Array.from({ length: 7 }, (_, index) => recent[index] ?? 'pending');
};

const formatCount = (value: number | undefined): string =>
    value === undefined ? '—' : TOKEN_FORMATTER.format(Math.trunc(value));
const formatAccuracy = (correctCount: number, total: number): string => {
    if (total <= 0) return '0%';
    const percentage = (correctCount / total) * 100;
    return Number.isInteger(percentage) ? `${percentage}%` : `${percentage.toFixed(1)}%`;
};
const formatOrdinal = (ordinal: number): string => String(Math.max(0, Math.trunc(ordinal))).padStart(3, '0');
const categoryDomId = (id: string): string => encodeURIComponent(id);

const difficultyBreakdown = (category: TruthCategoryView): Array<{ label: string; count: number }> => {
    const counts = new Map<string, number>();
    for (const task of category.tasks) {
        const label = task.difficulty?.trim();
        if (!label) continue;
        counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    const priority = new Map(['Easy', 'Medium', 'Hard'].map((label, index) => [label, index]));
    return [...counts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort(
            (left, right) =>
                (priority.get(left.label) ?? 100) - (priority.get(right.label) ?? 100) ||
                left.label.localeCompare(right.label),
        );
};

// ── Inline SVG icons ─────────────────────────────────────────────────────────
const CheckIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="none" aria-hidden="true">
        <path d="m2.2 6.2 2.3 2.3 5.3-5.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);
const CrossIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="none" aria-hidden="true">
        <path d="M3 3 9 9m0-6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
);
const LimitIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="currentColor" aria-hidden="true">
        <rect x="3" y="2.5" width="2" height="7" rx=".5" />
        <rect x="7" y="2.5" width="2" height="7" rx=".5" />
    </svg>
);
const ErrorIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="none" aria-hidden="true">
        <path d="M6 1.8 11 10H1L6 1.8Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M6 4.5v2.4M6 8.7v.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
);
const RunningIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="currentColor" aria-hidden="true">
        <circle cx="6" cy="6" r="2.4" />
    </svg>
);
const BrandLogo = () => (
    <svg viewBox="0 0 30 30" width="30" height="30" fill="none" aria-hidden="true">
        <rect x="4" y="13" width="4" height="13" rx="1.5" fill="currentColor" opacity=".55" />
        <rect x="13" y="7" width="4" height="19" rx="1.5" fill="currentColor" opacity=".8" />
        <rect x="22" y="3" width="4" height="23" rx="1.5" fill="currentColor" />
    </svg>
);
const RunIcon = () => (
    <svg viewBox="0 0 14 14" width="12" height="12" fill="currentColor" aria-hidden="true">
        <path d="m4 2 8 5-8 5V2Z" />
    </svg>
);
const StopIcon = () => (
    <svg viewBox="0 0 14 14" width="11" height="11" fill="currentColor" aria-hidden="true">
        <rect x="3" y="3" width="8" height="8" rx="1" />
    </svg>
);
const SettingsIcon = () => (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
        <path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4m6 6 1.4 1.4m0-8.8L11 5m-6 6-1.4 1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="8" cy="8" r="2.4" stroke="currentColor" strokeWidth="1.3" />
    </svg>
);

// ── Small presentational pieces ──────────────────────────────────────────────
const RecentResults = ({ model, cells }: { model: TruthModelView; cells: TruthCellState[] }) => (
    <RecentList className="truth-recent-results" aria-label={`${model.label} recent results`}>
        {recentForModel(model, cells).map((state, index) => {
            const label = `Recent result ${index + 1}: ${STATE_LABELS[state]}`;
            return (
                <RecentMarker
                    key={`${model.id}-recent-${index}`}
                    className={`truth-recent-marker truth-recent-marker--${state}`}
                    data-truth-recent="true"
                    data-state={state}
                    role="img"
                    aria-label={label}
                    title={label}
                >
                    <ResultIcon state={state} />
                </RecentMarker>
            );
        })}
    </RecentList>
);

const ResultIcon = ({ state }: { state: TruthCellState }) => {
    if (state === 'correct') return <CheckIcon />;
    if (state === 'incorrect') return <CrossIcon />;
    if (state === 'limit') return <LimitIcon />;
    if (state === 'error') return <ErrorIcon />;
    if (state === 'running') return <RunningIcon />;
    return null;
};

const SuiteProgress = ({
    catalog,
    models,
    cellsByModel,
}: {
    catalog: TruthCatalog;
    models: readonly TruthModelView[];
    cellsByModel: Map<string, TruthCellState[]>;
}) => (
    <ProgressSummary className="truth-progress-summary" aria-label="Suite progress by category">
        {catalog.categories.map((category) => {
            const states = category.tasks.map((task) => {
                const index = catalog.taskIndex.get(task.id);
                const modelStates = models.map((model) =>
                    index === undefined ? 'pending' : cellsByModel.get(model.id)?.[index] ?? 'pending',
                );
                if (modelStates.length === 0) return 'pending' as TruthCellState;
                if (modelStates.includes('running')) return 'running' as TruthCellState;
                if (modelStates.includes('error')) return 'error' as TruthCellState;
                if (modelStates.includes('incorrect')) return 'incorrect' as TruthCellState;
                if (modelStates.includes('limit')) return 'limit' as TruthCellState;
                if (modelStates.includes('correct')) return 'correct' as TruthCellState;
                return 'pending' as TruthCellState;
            });
            const correct = states.filter((state) => state === 'correct').length;
            const label = `${category.title} progress: ${correct} of ${states.length} positions correct`;
            return (
                <ProgressCategory key={category.id} className="truth-progress-category" data-category={category.id}>
                    <VisuallyHidden>{label}</VisuallyHidden>
                    <ProgressTrack
                        count={states.length}
                        className="truth-progress-track"
                        role="img"
                        aria-label={label}
                        title={label}
                    >
                        {category.tasks.map((task, index) => (
                            <span
                                key={`${category.id}-progress-${task.id}`}
                                className={`truth-progress-segment truth-progress-segment--${states[index]}`}
                                data-truth-progress-segment="true"
                                data-state={states[index]}
                                data-task-id={task.id}
                                aria-hidden="true"
                            />
                        ))}
                    </ProgressTrack>
                </ProgressCategory>
            );
        })}
    </ProgressSummary>
);

const DifficultyBreakdown = ({ category }: { category: TruthCategoryView }) => {
    const difficulties = difficultyBreakdown(category);
    if (difficulties.length === 0) return null;
    return (
        <DifficultyStrip
            className="truth-difficulty-strip"
            aria-label={`${category.title} difficulty counts`}
        >
            {difficulties.map((difficulty) => (
                <DifficultySegment
                    key={difficulty.label}
                    count={difficulty.count}
                    className={`truth-difficulty-segment truth-difficulty-segment--${difficulty.label.toLowerCase()}`}
                    data-cell-count={difficulty.count}
                    data-difficulty={difficulty.label}
                    aria-label={`${difficulty.label}: ${difficulty.count} questions`}
                    title={`${difficulty.label}: ${difficulty.count} questions`}
                >
                    <span>{`${difficulty.label} ${difficulty.count}`}</span>
                </DifficultySegment>
            ))}
        </DifficultyStrip>
    );
};

const CategoryResults = ({
    catalog,
    category,
    models,
    cellsByModel,
    currentOrdinal,
    runStatus,
    onSelectResult,
}: {
    catalog: TruthCatalog;
    category: TruthCategoryView;
    models: readonly TruthModelView[];
    cellsByModel: Map<string, TruthCellState[]>;
    currentOrdinal: number;
    runStatus: TruthRunStatus;
    onSelectResult?: (selection: TruthResultSelection) => void;
}) => (
    <CategoryGroup
        className="truth-category-group"
        data-category={category.id}
        data-testid={`truth-category-${category.id}`}
        aria-labelledby={`truth-category-heading-${categoryDomId(category.id)}`}
    >
        <div className="truth-category-heading-row">
            <div>
                <h3 id={`truth-category-heading-${categoryDomId(category.id)}`} className="truth-category-heading">
                    {category.title}
                </h3>
                {category.section && category.section !== category.title ? (
                    <span className="truth-category-section">{category.section}</span>
                ) : null}
            </div>
            <span className="truth-category-count" aria-label={`${category.tasks.length} questions`}>
                {category.tasks.length}
            </span>
        </div>
        <DifficultyBreakdown category={category} />
        <CategoryRows className="truth-category-rows">
            {models.length === 0 ? (
                <div className="truth-category-empty">No model results</div>
            ) : (
                models.map((model) => {
                    const cells = cellsByModel.get(model.id) ?? pendingCells(catalog);
                    const categoryCorrect = category.tasks.filter((task) => {
                        const index = catalog.taskIndex.get(task.id);
                        return index !== undefined && cells[index] === 'correct';
                    }).length;
                    const activeIndex = activeTaskIndexForModel(model, catalog);
                    const rowCurrentIndex =
                        activeIndex ??
                        (models.length === 1 && runStatus === 'running' && currentOrdinal > 0
                            ? currentOrdinal - 1
                            : undefined);
                    const suppliedElapsed = finiteNumber(model.categoryElapsedMs?.[category.id]);
                    const questionElapsedValues = category.tasks
                        .map((task) => finiteNumber(model.taskElapsedMs?.[task.id] ?? model.questionElapsedMs?.[task.id]))
                        .filter((value): value is number => value !== undefined);
                    const elapsed = suppliedElapsed ?? (questionElapsedValues.length > 0
                        ? questionElapsedValues.reduce((sum, value) => sum + value, 0)
                        : undefined);
                    return (
                        <ResultModelRow
                            className="truth-result-model-row"
                            key={`${category.id}-${model.id}`}
                            data-model-id={model.id}
                            data-category={category.id}
                        >
                            <ResultModelLabel className="truth-result-model-label" title={model.label}>
                                {model.label}
                            </ResultModelLabel>
                            <CellTrack
                                count={category.tasks.length}
                                className="truth-cell-track"
                                role="group"
                                aria-label={`${model.label} ${category.title} questions`}
                            >
                                {category.tasks.map((task) => {
                                    const index = catalog.taskIndex.get(task.id);
                                    const taskOrdinal = index === undefined ? 0 : index + 1;
                                    const state = index === undefined ? 'pending' : cells[index] ?? 'pending';
                                    const isCurrent = rowCurrentIndex === index;
                                    const questionElapsed = finiteNumber(
                                        model.taskElapsedMs?.[task.id] ?? model.questionElapsedMs?.[task.id],
                                    );
                                    const elapsedSuffix = questionElapsed === undefined
                                        ? ''
                                        : `, elapsed ${formatElapsedMs(questionElapsed)}`;
                                    const label = `${model.label}, question ${taskOrdinal} (${task.title}), ${category.title}: ${STATE_LABELS[state]}${elapsedSuffix}`;
                                    const select = () => {
                                        if (!onSelectResult || index === undefined) return;
                                        onSelectResult({
                                            modelId: model.id,
                                            taskId: task.id,
                                            model,
                                            task,
                                            state,
                                            category: category.title,
                                        });
                                    };
                                    return (
                                        <TruthResultCell
                                            type="button"
                                            key={`${model.id}-${task.id}`}
                                            className={`truth-result-cell truth-result-cell--${state}${isCurrent ? ' truth-result-cell--current' : ''}${onSelectResult ? '' : ' truth-result-cell--static'}`}
                                            data-truth-cell="true"
                                            data-testid={`truth-cell-${model.id}-${task.id}`}
                                            data-model-id={model.id}
                                            data-task-id={task.id}
                                            data-question-ordinal={taskOrdinal}
                                            data-category={category.id}
                                            data-difficulty={task.difficulty}
                                            data-state={state}
                                            data-elapsed-ms={questionElapsed}
                                            aria-label={label}
                                            aria-current={isCurrent ? 'step' : undefined}
                                            aria-disabled={!onSelectResult}
                                            tabIndex={onSelectResult ? 0 : -1}
                                            title={label}
                                            onClick={select}
                                            onKeyDown={(event) => {
                                                const isActivationKey =
                                                    event.key === 'Enter' ||
                                                    event.key === ' ' ||
                                                    event.key === 'Space' ||
                                                    event.key === 'Spacebar';
                                                if (onSelectResult && isActivationKey) {
                                                    event.preventDefault();
                                                    select();
                                                }
                                            }}
                                        >
                                            <span className="truth-result-cell-bar" aria-hidden="true" />
                                            {questionElapsed !== undefined ? (
                                                <span
                                                    className="truth-result-cell-elapsed"
                                                    data-testid={`truth-question-elapsed-${model.id}-${task.id}`}
                                                    aria-hidden="true"
                                                >
                                                    {`${Math.round(questionElapsed)}ms`}
                                                </span>
                                            ) : null}
                                        </TruthResultCell>
                                    );
                                })}
                            </CellTrack>
                            <ResultModelSummary
                                className="truth-result-model-summary"
                                aria-label={`${model.label} ${category.title} summary`}
                            >
                                <span
                                    className="truth-result-model-correct"
                                    data-testid={`truth-category-correct-${category.id}-${model.id}`}
                                >
                                    {`${categoryCorrect} / ${category.tasks.length} correct`}
                                </span>
                                <span
                                    className="truth-result-model-elapsed"
                                    data-testid={`truth-category-elapsed-${category.id}-${model.id}`}
                                    title="Sum of completed question durations in this category"
                                >
                                    {`Recorded elapsed: ${formatElapsedMs(elapsed)}`}
                                </span>
                            </ResultModelSummary>
                        </ResultModelRow>
                    );
                })
            )}
        </CategoryRows>
    </CategoryGroup>
);

const ModelComparisonRow = ({
    model,
    index,
    cells,
    catalog,
    currentOrdinal,
    runStatus,
}: {
    model: TruthModelView;
    index: number;
    cells: TruthCellState[];
    catalog: TruthCatalog;
    currentOrdinal: number;
    runStatus: TruthRunStatus;
}) => {
    const accent = model.accentColor ?? model.accent ?? model.color ?? DEFAULT_ACCENTS[index % DEFAULT_ACCENTS.length];
    const cumulative =
        finiteNumber(model.cumulativeCompletionTokens) ??
        finiteNumber(model.cumulativeTokens) ??
        finiteNumber(model.cumulativeOutputTokens) ??
        finiteNumber(model.completionTokens);
    const currentTokens =
        finiteNumber(model.currentQuestionTokens) ??
        finiteNumber(model.currentQuestionOutputTokens) ??
        finiteNumber(model.questionTokens) ??
        finiteNumber(model.currentTokens);
    const currentDuration = finiteNumber(model.currentQuestionDurationMs);
    const total = catalog.tasks.length;
    const correctCount = correctCountForModel(model, cells, total);
    const accuracy = formatAccuracy(correctCount, total);
    const activeIndex = activeTaskIndexForModel(model, catalog);
    const rowCurrentIndex = activeIndex ?? (currentOrdinal > 0 ? currentOrdinal - 1 : undefined);
    const currentState = rowCurrentIndex !== undefined ? cells[rowCurrentIndex] ?? 'pending' : 'pending';
    const explicitStatus = model.currentQuestionStatus ?? model.currentStatus ?? model.status;
    const inferredStatus =
        activeIndex !== undefined
            ? explicitStatus && /question\s+\d+/i.test(explicitStatus)
                ? explicitStatus
                : `Generating question ${activeIndex + 1}`
            : model.modelStatus === 'complete'
              ? 'Complete'
              : model.modelStatus === 'stopped'
                ? 'Stopped'
                : model.modelStatus === 'error'
                  ? 'Error'
                  : explicitStatus ??
                    (model.modelStatus === 'running'
                        ? runStatus === 'running'
                            ? 'Queued'
                            : 'Running'
                        : runStatus === 'running'
                          ? 'Queued'
                          : runStatus === 'complete'
                            ? 'Complete'
                            : runStatus === 'stopped'
                              ? 'Stopped'
                              : runStatus === 'error'
                                ? 'Error'
                                : currentState === 'running'
                                  ? 'Generating'
                                  : 'Ready');
    const active =
        activeIndex !== undefined ||
        (rowCurrentIndex !== undefined &&
            currentState === 'running' &&
            (runStatus === 'running' || runStatus === 'idle')) ||
        /generat|running|active/i.test(inferredStatus);
    const progress = total > 0 ? `${(correctCount / total) * 100}%` : '0%';
    const suppliedElapsed = finiteNumber(model.elapsedMs);
    const elapsed = suppliedElapsed ?? recordedElapsedForModel(model);
    const elapsedFinal = model.elapsedIsFinal === true && suppliedElapsed !== undefined;
    const elapsedCaption =
        elapsed === undefined ? 'no elapsed yet' : elapsedFinal ? 'wall elapsed' : 'recorded question sum';
    return (
        <div
            className="truth-comparison-row"
            role="row"
            data-testid={`truth-model-row-${model.id}`}
            data-model-id={model.id}
        >
            <div className="truth-model-cell" role="cell">
                <ModelName accent={accent} className="truth-model-name" title={model.label}>
                    {model.label}
                </ModelName>
                <RecentResults model={model} cells={cells} />
            </div>
            <div
                className="truth-token-cell"
                role="cell"
                data-testid={`truth-cumulative-${model.id}`}
                data-mobile-label="Cumulative tokens"
                title="Completion/output tokens only. Provider usage is preferred; ~ marks streamed character estimates."
            >
                <span className="truth-metric-value">{`${model.tokenEstimate && cumulative !== undefined ? '~' : ''}${formatCount(cumulative)}`}</span>
            </div>
            <div
                className="truth-question-cell"
                role="cell"
                data-testid={`truth-current-tokens-${model.id}`}
                data-mobile-label="This question"
                title="Current-question completion/output tokens and duration when available."
            >
                <span className="truth-current-token">
                    {active && currentTokens !== undefined
                        ? `+${model.currentTokenEstimate ? '~' : ''}${formatCount(currentTokens)}`
                        : currentTokens !== undefined
                          ? `${model.currentTokenEstimate ? '~' : ''}${formatCount(currentTokens)}`
                          : '—'}
                </span>
                <span className="truth-question-caption">
                    {currentDuration !== undefined
                        ? `${formatElapsedMs(currentDuration)} · output tokens`
                        : 'output tokens'}
                </span>
            </div>
            <div className="truth-result-cell-column" role="cell">
                <ProgressBar
                    className="truth-progress-bar"
                    role="progressbar"
                    aria-label={`${model.label} correct answers`}
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={correctCount}
                    title={`${correctCount} of ${total} correct`}
                >
                    <ProgressFill progress={progress} accent={accent} className="truth-progress-fill">
                        <ProgressMarker className="truth-progress-marker" aria-hidden="true" />
                    </ProgressFill>
                </ProgressBar>
                <span className="truth-result-status" data-testid={`truth-status-${model.id}`}>{inferredStatus}</span>
            </div>
            <div
                className="truth-elapsed-cell"
                role="cell"
                data-testid={`truth-elapsed-${model.id}`}
                data-mobile-label="Elapsed"
                data-elapsed-kind={elapsedFinal ? 'wall' : 'recorded'}
                title={elapsedFinal ? 'Runner-measured wall elapsed time for this model' : 'Sum of completed question durations; not a ticking wall clock'}
            >
                <span className="truth-elapsed-value">{formatElapsedMs(elapsed)}</span>
                <span className="truth-elapsed-caption">{elapsedCaption}</span>
            </div>
            <div className="truth-accuracy-cell" role="cell" data-testid={`truth-accuracy-${model.id}`} data-mobile-label="Accuracy">
                <strong className="truth-accuracy-value" data-accuracy={total > 0 ? (correctCount / total) * 100 : 0} aria-label={`${accuracy} accuracy`}>
                    {accuracy}
                </strong>
                <span className="truth-accuracy-detail">{correctCount} / {total}</span>
            </div>
        </div>
    );
};

// ── Public board ─────────────────────────────────────────────────────────────
export const TruthBoard = React.memo((props: TruthBoardProps) => {
    const {
        tasks = [],
        suite,
        catalog: suppliedCatalog,
        models = [],
        subtitle,
        suiteLabel,
        modelLabel,
        suiteSubtitle,
        modelSubtitle,
        currentTask,
        currentTaskId,
        currentQuestion,
        currentQuestionOrdinal,
        runStatus: runStatusProp,
        status,
        onRun,
        runDisabled = false,
        runDisabledReason,
        onStop,
        onSettings,
        onSelectResult,
    } = props;

    // The live host may supply the exact same normalized catalog it uses for
    // callbacks; standalone adapters get the identical normalization here.
    const catalog = React.useMemo(
        () => suppliedCatalog ?? buildTruthCatalog(tasks as readonly TruthTaskInput[], suite),
        [suppliedCatalog, tasks, suite],
    );
    const runStatus = runStatusProp ?? status ?? 'idle';
    const total = catalog.tasks.length;
    const emptySuite = total === 0;

    // Resolve an explicit header request by stable ID first, then loaded-order
    // ordinal. With no explicit request, use each model's own activity.
    const hasExplicitHeader =
        currentTask !== undefined ||
        currentQuestionOrdinal !== undefined ||
        currentQuestion !== undefined ||
        currentTaskId !== undefined;
    const currentTaskObject =
        typeof currentTask === 'object' && currentTask !== null ? currentTask : undefined;
    let requestedId: string | undefined;
    if (currentTaskObject) requestedId = String(currentTaskObject.id);
    else if (isString(currentTask) || isNumber(currentTask)) requestedId = String(currentTask);
    else if (currentTaskId !== undefined) requestedId = String(currentTaskId);
    const requestedOrdinal = currentQuestionOrdinal ?? currentQuestion;
    let activeTask: TruthTaskView | null | undefined;
    if (currentTask === null && currentTaskId === undefined) {
        activeTask = null;
    } else if (requestedId !== undefined) {
        activeTask = catalog.taskById.get(requestedId) ?? null;
        // Numeric currentTask was the old ordinal API. Prefer a real stable ID,
        // then use the loaded-order ordinal only when that ID is absent.
        if (!activeTask && isNumber(currentTask) && Number.isFinite(currentTask) && currentTask > 0) {
            activeTask = catalog.tasks[Math.trunc(currentTask) - 1] ?? null;
        }
        if (!activeTask && currentTaskObject) {
            activeTask = buildTruthCatalog([currentTaskObject as TruthTaskInput], suite).tasks[0] ?? null;
        }
    } else if (requestedOrdinal !== undefined && requestedOrdinal > 0) {
        activeTask = catalog.tasks[Math.trunc(requestedOrdinal) - 1] ?? null;
    } else if (!hasExplicitHeader) {
        activeTask = headerTaskForModels(models, catalog, runStatus) ?? null;
    } else {
        activeTask = null;
    }
    const activeIndex = activeTask ? catalog.taskIndex.get(activeTask.id) : undefined;
    const requestedNumber = finiteNumber(requestedOrdinal);
    const displayOrdinal = activeIndex !== undefined
        ? activeIndex + 1
        : requestedNumber !== undefined && requestedNumber > 0 && !emptySuite
          ? clamp(Math.trunc(requestedNumber), 1, total)
          : 0;

    const cellsByModel = new Map<string, TruthCellState[]>(
        models.map((model) => {
            const cells = cellsForModel(model, catalog);
            const activeIndexForModel = activeTaskIndexForModel(model, catalog);
            const legacyIndex =
                models.length === 1 && activeIndexForModel === undefined && runStatus === 'running' && displayOrdinal > 0
                    ? displayOrdinal - 1
                    : undefined;
            const runningIndex = activeIndexForModel ?? legacyIndex;
            if (runningIndex !== undefined && runningIndex >= 0 && runningIndex < cells.length) {
                // Explicit per-model activity wins over a stale terminal cell;
                // the legacy single-model fallback never overwrites a result.
                if (activeIndexForModel !== undefined || cells[runningIndex] === 'pending') {
                    cells[runningIndex] = 'running';
                }
            }
            return [model.id, cells] as const;
        }),
    );
    const headerSubtitle =
        subtitle ??
        suiteSubtitle ??
        modelSubtitle ??
        (modelLabel && suiteLabel
            ? `${modelLabel} / ${suiteLabel}`
            : modelLabel ?? suiteLabel ?? `Discovered plugin suite · ${total} ${total === 1 ? 'question' : 'questions'}`);
    const disabled = runDisabled || emptySuite || models.length === 0;
    const disabledReason = emptySuite
        ? 'No questions were discovered in this suite.'
        : models.length === 0
          ? 'Select at least one loaded model.'
          : runDisabledReason ?? 'Select at least one loaded model.';

    return (
        <BoardShell
            className="truth-board"
            data-testid="truth-board"
            sm={{ padding: '36px 40px' }}
            lg={{ padding: '44px 52px 52px' }}
        >
            <BoardContent className="truth-board-content">
                <HeaderBar
                    className="truth-header"
                    sm={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                >
                    <HeaderIdentity className="truth-header-identity">
                        <BrandMark className="truth-brand-mark"><BrandLogo /></BrandMark>
                        <BrandTitle>Truth Benchmark</BrandTitle>
                        <HeaderDivider className="truth-header-divider" aria-hidden="true" />
                        <HeaderSubtitle className="truth-header-subtitle">{headerSubtitle}</HeaderSubtitle>
                    </HeaderIdentity>
                    <HeaderActions className="truth-header-actions">
                        <RunStatus className={`truth-run-status truth-run-status--${runStatus}`} role="status" data-testid="truth-run-status">
                            <StatusDot className="truth-status-dot" aria-hidden="true" />
                            <span>{RUN_LABELS[runStatus]}</span>
                        </RunStatus>
                        <QuestionCounter
                            className="truth-question-counter"
                            data-testid="truth-current-question"
                            data-ordinal={formatOrdinal(displayOrdinal)}
                            aria-label={`Current question ${displayOrdinal} of ${total}`}
                            aria-live="polite"
                            aria-atomic="true"
                        >
                            <span data-testid="truth-current-question-ordinal">{formatOrdinal(displayOrdinal)}</span>
                            <span className="truth-counter-total">{` / ${total}`}</span>
                        </QuestionCounter>
                        {runStatus === 'running' && onStop ? (
                            <TruthActionButton type="button" className="truth-action-button truth-action-button--stop" onClick={onStop} aria-label="Stop benchmark">
                                <StopIcon />Stop
                            </TruthActionButton>
                        ) : onRun ? (
                            <TruthActionButton
                                type="button"
                                className="truth-action-button truth-action-button--run"
                                onClick={onRun}
                                aria-label="Run benchmark"
                                disabled={disabled}
                                aria-disabled={disabled}
                                title={disabled ? disabledReason : undefined}
                            >
                                <RunIcon />Run
                            </TruthActionButton>
                        ) : null}
                        {onSettings ? (
                            <TruthActionButton type="button" className="truth-action-button truth-action-button--settings" onClick={onSettings} aria-label="Benchmark settings">
                                <SettingsIcon />Settings
                            </TruthActionButton>
                        ) : null}
                    </HeaderActions>
                </HeaderBar>

                {catalog.categories.length > 0 ? (
                    <SuiteProgress catalog={catalog} models={models} cellsByModel={cellsByModel} />
                ) : null}

                <TaskHeader className="truth-task-header">
                    <Breadcrumb className="truth-breadcrumb" aria-label="Breadcrumb">
                        {activeTask
                            ? `${activeTask.categoryTitle ?? activeTask.category} / ${activeTask.section ?? activeTask.sectionLabel ?? 'Suite'} / #${activeTask.id}`
                            : 'Benchmark / Suite / —'}
                    </Breadcrumb>
                    <TaskTitle className="truth-task-title">
                        {activeTask?.title ?? (emptySuite ? 'No questions discovered' : 'No active task')}
                    </TaskTitle>
                    {activeTask ? (
                        <div className="truth-task-meta">
                            {activeTask.difficulty ? <span className="truth-difficulty-badge">{activeTask.difficulty}</span> : null}
                            <span>{`Question ${displayOrdinal} of ${total}`}</span>
                        </div>
                    ) : null}
                </TaskHeader>

                <ComparisonCard className="truth-comparison-card" aria-labelledby="truth-comparison-title">
                    <PanelHeader className="truth-panel-header">
                        <div>
                            <PanelTitle id="truth-comparison-title">Model comparison</PanelTitle>
                            <PanelSubtitle>Completion/output tokens (~ = streamed estimate) and discovered-suite accuracy</PanelSubtitle>
                        </div>
                    </PanelHeader>
                    <div className="truth-comparison-table" role="table" aria-label="Model comparison">
                        <div className="truth-comparison-header" role="row">
                            <div role="columnheader">Model</div>
                            <div role="columnheader">Cumulative tokens</div>
                            <div role="columnheader">This question</div>
                            <div role="columnheader">Result</div>
                            <div role="columnheader">Elapsed</div>
                            <div role="columnheader">Accuracy</div>
                        </div>
                        {models.length === 0 ? (
                            <div role="row">
                                <div role="cell" aria-colspan={6}>
                                    <EmptyState className="truth-comparison-empty" role="status">
                                        No models selected. Choose a model to compare benchmark results.
                                    </EmptyState>
                                </div>
                            </div>
                        ) : (
                            models.map((model, index) => (
                                <ModelComparisonRow
                                    key={model.id}
                                    model={model}
                                    index={index}
                                    cells={cellsByModel.get(model.id) ?? []}
                                    catalog={catalog}
                                    currentOrdinal={models.length === 1 && (runStatus === 'running' || runStatus === 'idle') ? displayOrdinal : 0}
                                    runStatus={runStatus}
                                />
                            ))
                        )}
                    </div>
                </ComparisonCard>

                <ResultsCard className="truth-results-card" aria-labelledby="truth-results-title">
                    <PanelHeader className="truth-panel-header truth-results-panel-header">
                        <div>
                            <PanelTitle id="truth-results-title">Question results</PanelTitle>
                            <PanelSubtitle>Every discovered question, grouped by plugin category</PanelSubtitle>
                        </div>
                        <div className="truth-legend" aria-label="Result state legend">
                            <span className="truth-legend-item truth-legend-item--correct"><CheckIcon />Correct</span>
                            <span className="truth-legend-item truth-legend-item--incorrect"><CrossIcon />Incorrect</span>
                            <span className="truth-legend-item truth-legend-item--limit"><LimitIcon />Limit hit</span>
                            <span className="truth-legend-item truth-legend-item--error"><ErrorIcon />Execution error</span>
                            <span className="truth-legend-item truth-legend-item--running"><RunningIcon />Running</span>
                            <span className="truth-legend-item truth-legend-item--pending"><span className="truth-legend-pending" aria-hidden="true" />Pending / empty</span>
                        </div>
                    </PanelHeader>
                    <ResultsScroll className="truth-results-scroll">
                        {catalog.categories.length === 0 ? (
                            <EmptyState className="truth-results-empty" role="status">
                                No questions discovered. Inject a suite with tasks to populate question results.
                            </EmptyState>
                        ) : (
                            <ResultsGrid className="truth-results-grid">
                                {catalog.categories.map((category) => (
                                    <CategoryResults
                                        key={category.id}
                                        catalog={catalog}
                                        category={category}
                                        models={models}
                                        cellsByModel={cellsByModel}
                                        currentOrdinal={displayOrdinal}
                                        runStatus={runStatus}
                                        onSelectResult={onSelectResult}
                                    />
                                ))}
                            </ResultsGrid>
                        )}
                    </ResultsScroll>
                </ResultsCard>
            </BoardContent>
        </BoardShell>
    );
});

TruthBoard.displayName = 'TruthBoard';

// Re-export the contracts from the component entry as well as the barrel so
// integrators can choose either import path without rewriting their adapters.
export { TRUTH_CATEGORY_SIZE, TRUTH_SUITE_TOTAL } from './types';
export type {
    TruthBoardProps,
    TruthCatalog,
    TruthCellState,
    TruthCategoryView,
    TruthModelView,
    TruthResultSelection,
    TruthResultState,
    TruthRunStatus,
    TruthTaskView,
} from './types';
