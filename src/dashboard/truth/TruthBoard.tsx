// dashboard/truth/TruthBoard.tsx — pure React presentation for Truth Benchmark.
//
// This module is a view, not a runner. It renders the four category ranges and
// all 200 task positions for every selected model, while leaving data loading,
// execution, persistence, and answer inspection to the integrating parent.
import React from 'react';
import { styledComponent } from '@presource/react';
import {
    TRUTH_CATEGORY_SIZE,
    TRUTH_SUITE_TOTAL,
    type TruthBoardProps,
    type TruthCellState,
    type TruthModelView,
    type TruthResultSelection,
    type TruthResultState,
    type TruthRunStatus,
    type TruthTaskView
} from './types';
import './truth-board.css';

// Fixed suite geometry: four adjacent 50-question categories. Coding has an
// additional difficulty breakdown (12 easy, 15 medium, and 23 hard questions).
export const TRUTH_CATEGORIES = [
    { key: 'math', label: 'Math', start: 1, end: 50 },
    { key: 'coding', label: 'Coding', start: 51, end: 100 },
    { key: 'science', label: 'Science', start: 101, end: 150 },
    { key: 'instruction', label: 'Instruction following', start: 151, end: 200 }
] as const;

export type TruthCategory = (typeof TRUTH_CATEGORIES)[number];

const CODING_DIFFICULTIES = [
    { key: 'easy', label: 'Easy', count: 12, start: 51, end: 62 },
    { key: 'medium', label: 'Medium', count: 15, start: 63, end: 77 },
    { key: 'hard', label: 'Hard', count: 23, start: 78, end: 100 }
] as const;

const DEFAULT_ACCENTS = ['#5eead4', '#93c5fd', '#c4b5fd', '#f0abfc', '#fcd34d'];
const CATEGORY_DISPLAY_LABELS: Record<string, string> = {
    math: 'Math',
    coding: 'Coding',
    science: 'Science',
    instruction: 'Instruction following',
    'instruction following': 'Instruction following'
};
const STATE_LABELS: Record<TruthCellState, string> = {
    pending: 'Pending',
    running: 'Running',
    correct: 'Correct',
    incorrect: 'Incorrect',
    limit: 'Limit hit',
    error: 'Execution error'
};
const RUN_LABELS: Record<TruthRunStatus, string> = {
    idle: 'Ready',
    running: 'Running',
    complete: 'Complete',
    stopped: 'Stopped',
    error: 'Error'
};
const TOKEN_FORMATTER = new Intl.NumberFormat('en-US');

// ── Layout primitives ────────────────────────────────────────────────────────
// The large sections use styledComponent so the board follows the repository's
// Emotion conventions. The companion stylesheet owns compact cell and responsive
// details; no inline style objects are needed for those one-off layouts.
const BoardShell = styledComponent('main', {
    minHeight: '100vh',
    display: 'flex',
    boxSizing: 'border-box',
    background: '#090d10',
    color: '#f3f7f8',
    padding: 32,
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
});

const BoardContent = styledComponent('div', {
    flex: 1,
    width: '100%',
    minHeight: 0,
    maxWidth: 1680,
    margin: '0 auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 26
});

const HeaderBar = styledComponent('header', {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 22,
    width: '100%'
});

const HeaderIdentity = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    minWidth: 0
});

const HeaderActions = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 14
});

const BrandMark = styledComponent('div', {
    width: 30,
    height: 30,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#5eead4'
});

const BrandTitle = styledComponent('h1', {
    margin: 0,
    color: '#f7fafb',
    fontSize: 18,
    lineHeight: 1.2,
    fontWeight: 750,
    letterSpacing: '-0.025em',
    whiteSpace: 'nowrap'
});

const HeaderDivider = styledComponent('div', {
    width: 1,
    height: 22,
    flexShrink: 0,
    background: '#354047'
});

const HeaderSubtitle = styledComponent('span', {
    color: '#8b9aa3',
    fontSize: 12,
    lineHeight: 1.4,
    minWidth: 0,
    overflowWrap: 'anywhere'
});

const RunStatus = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    gap: 7,
    color: '#a7b5bc',
    fontSize: 12,
    fontWeight: 600,
    whiteSpace: 'nowrap'
});

const StatusDot = styledComponent('span', {
    width: 7,
    height: 7,
    flexShrink: 0,
    borderRadius: '50%',
    background: '#5eead4'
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
    whiteSpace: 'nowrap'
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
    cursor: 'pointer'
});

const ProgressSummary = styledComponent('div', {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 12,
    width: '100%',
    padding: '2px 0 0'
});

const ProgressCategory = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    minWidth: 0
});

const ProgressTrack = styledComponent('div', {
    display: 'grid',
    gridTemplateColumns: `repeat(${TRUTH_CATEGORY_SIZE}, minmax(0, 1fr))`,
    gap: 2,
    width: '100%',
    height: 4,
    overflow: 'hidden',
    borderRadius: 2,
    background: '#162127'
});

const TaskHeader = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    padding: '2px 0 0'
});

const Breadcrumb = styledComponent('nav', {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    color: '#87969f',
    fontSize: 12,
    lineHeight: 1.4
});

const TaskTitle = styledComponent('h2', {
    margin: 0,
    maxWidth: 1100,
    color: '#f5f8f9',
    fontSize: 30,
    lineHeight: 1.16,
    letterSpacing: '-0.035em',
    fontWeight: 720,
    overflowWrap: 'anywhere'
});

const PanelHeader = styledComponent('div', {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    padding: '20px 22px 16px'
});

const PanelTitle = styledComponent('h2', {
    margin: 0,
    color: '#f2f6f7',
    fontSize: 15,
    lineHeight: 1.25,
    fontWeight: 650,
    letterSpacing: '-0.015em'
});

const PanelSubtitle = styledComponent('span', {
    display: 'block',
    marginTop: 4,
    color: '#82919a',
    fontSize: 11,
    lineHeight: 1.4
});

const ComparisonCard = styledComponent('section', {
    overflow: 'hidden',
    border: '1px solid #283036',
    borderRadius: 14,
    background: '#10171c',
    boxShadow: '0 12px 34px rgba(0, 0, 0, 0.12)'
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
    boxShadow: '0 12px 34px rgba(0, 0, 0, 0.12)'
});

const ResultsScroll = styledComponent('div', {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    overflowX: 'auto',
    padding: '0 20px 20px',
    scrollbarColor: '#35434a #10171c',
    scrollbarWidth: 'thin'
});

const ResultsGrid = styledComponent('div', {
    flex: 1,
    display: 'grid',
    // Stack by default. Responsive props below provide a 2×2 intermediate
    // matrix and the target's four adjacent category groups on wide desktops.
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridAutoRows: 'auto',
    alignItems: 'stretch',
    alignContent: 'start',
    gap: 14,
    minWidth: 0
});

const CategoryGroup = styledComponent('section', {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    padding: 14,
    border: '1px solid #243038',
    borderRadius: 10,
    background: '#0d1419'
});

const CategoryRows = styledComponent('div', {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    marginTop: 13
});

const ResultModelRow = styledComponent('div', {
    display: 'grid',
    gridTemplateColumns: '88px minmax(0, 1fr)',
    alignItems: 'center',
    gap: 8,
    minWidth: 0
});

const ResultModelLabel = styledComponent('span', {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: '#9aaab2',
    fontSize: 12,
    lineHeight: 1.25
});

const CellTrack = styledComponent('div', {
    display: 'grid',
    gridTemplateColumns: `repeat(${TRUTH_CATEGORY_SIZE}, minmax(0, 1fr))`,
    gap: 2,
    width: '100%',
    minWidth: 0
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
    // No horizontal padding: at four-across density the border box must leave
    // a positive content width for the icon-free state bar.
    padding: 0,
    overflow: 'hidden',
    border: '1px solid #26343a',
    borderRadius: 2,
    background: '#111a20',
    color: '#dce8e8',
    fontFamily: "'SFMono-Regular', Consolas, monospace",
    fontSize: 8,
    lineHeight: 1,
    cursor: 'pointer'
});

const DifficultyStrip = styledComponent('div', {
    display: 'flex',
    gap: 8,
    width: '100%',
    marginTop: 14
});

const DifficultySegment = styledComponent('div', {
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
    overflow: 'hidden'
});

const RecentList = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    minHeight: 11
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
    color: '#dce8e8'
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
    whiteSpace: 'nowrap'
});

const ProgressBar = styledComponent('div', {
    position: 'relative',
    width: '100%',
    height: 6,
    flexShrink: 0,
    borderRadius: 999,
    background: '#223038',
    overflow: 'visible'
});

const ProgressFill = styledComponent<{ progress: string; accent: string }>('div', {
    position: 'relative',
    width: ({ progress }) => progress,
    height: '100%',
    minWidth: 0,
    borderRadius: 999,
    background: ({ accent }) => accent
});

const ProgressMarker = styledComponent('span', {
    position: 'absolute',
    top: -2,
    right: -1,
    width: 3,
    height: 10,
    borderRadius: 2,
    background: '#e2fff6',
    boxShadow: '0 0 0 1px rgba(9, 13, 16, 0.35)'
});

const EmptyState = styledComponent('div', {
    padding: '28px 22px',
    color: '#82919a',
    fontSize: 12,
    lineHeight: 1.5,
    textAlign: 'center'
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
    border: 0
});

// Button props are widened at the styledComponent boundary because its public
// type intentionally exposes only generic HTML attributes.
type TruthButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
    className?: string;
};
const TruthActionButton = ActionButton as unknown as React.FC<TruthButtonProps>;
const TruthResultCell = ResultCell as unknown as React.FC<TruthButtonProps>;

// ── Data normalization ───────────────────────────────────────────────────────
// Missing positions are pending placeholders, not fabricated results. This is
// what keeps a partially loaded run at exactly 200 cells per selected model.
const normalizeState = (value: unknown): TruthCellState => {
    if (value === 'correct' || value === 'incorrect' || value === 'running' || value === 'pending') return value;
    if (value === 'limit' || value === 'limit_hit' || value === 'limit-hit') return 'limit';
    if (value === 'error' || value === 'execution_error' || value === 'execution-error') return 'error';
    return 'pending';
};

const finiteNumber = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) ? value : undefined;

const clamp = (value: number, minimum: number, maximum: number): number =>
    Math.min(maximum, Math.max(minimum, value));

const categoryForOrdinal = (ordinal: number): TruthCategory =>
    TRUTH_CATEGORIES.find((category) => ordinal >= category.start && ordinal <= category.end) ??
    TRUTH_CATEGORIES[0];

const isZeroBasedTaskCatalog = (tasks: readonly TruthTaskView[]): boolean =>
    tasks.length > 0 && tasks.every((task, index) => task.id === index);

// The generated suite uses short category keys and metadata labels such as
// "Math · AIME-style". Normalize those adapter shapes to the screenshot's
// "Math / AIME-style" breadcrumb without importing the task module.
const normalizeTaskView = (task: TruthTaskView, ordinal: number): TruthTaskView => {
    const fallbackCategory = categoryForOrdinal(ordinal);
    const rawCategory = task.category?.trim();
    const category = rawCategory
        ? CATEGORY_DISPLAY_LABELS[rawCategory.toLowerCase()] ?? rawCategory
        : fallbackCategory.label;
    const rawSection = task.sectionLabel?.trim();
    const sectionParts = rawSection?.split('·') ?? [];
    const sectionLabel = rawSection
        ? sectionParts.length > 1
            ? sectionParts[sectionParts.length - 1].trim()
            : rawSection
        : category;
    return { ...task, category, sectionLabel };
};

// Resolve a task by id first, then support both one-based and zero-based task
// arrays. The fallback is only a label for an as-yet unloaded question.
const taskForOrdinal = (tasks: readonly TruthTaskView[], ordinal: number): TruthTaskView => {
    const category = categoryForOrdinal(ordinal);
    const zeroBasedCatalog = isZeroBasedTaskCatalog(tasks);
    const direct = zeroBasedCatalog ? undefined : tasks.find((task) => task.id === ordinal);
    const oneBasedPosition = tasks[ordinal - 1];
    const zeroBasedPosition = tasks[ordinal];
    const task = zeroBasedCatalog
        ? oneBasedPosition
        : direct ??
          (zeroBasedPosition?.id === ordinal - 1 ? zeroBasedPosition : oneBasedPosition) ??
          undefined;
    const difficulty =
        task?.difficulty ??
        (ordinal >= 51 && ordinal <= 100
            ? ordinal <= 62
                ? 'Easy'
                : ordinal <= 77
                  ? 'Medium'
                  : 'Hard'
            : undefined);
    const normalized = normalizeTaskView(
        task ?? {
            id: ordinal,
            title: `Task ${ordinal}`,
            category: category.label,
            sectionLabel: category.label,
            difficulty
        },
        ordinal
    );
    return { ...normalized, id: ordinal, difficulty: normalized.difficulty ?? difficulty };
};

const pendingCellArray = (): TruthCellState[] =>
    Array.from({ length: TRUTH_SUITE_TOTAL }, (): TruthCellState => 'pending');

// A row's active position is authoritative. The global header ordinal is only
// a legacy fallback for a single-model adapter; it must never paint every row
// when several models are running different tasks.
const activeOrdinalForModel = (model: TruthModelView): number | undefined => {
    const value = finiteNumber(model.activeTaskId);
    if (value === undefined) return undefined;
    const ordinal = Math.trunc(value);
    return ordinal >= 1 && ordinal <= TRUTH_SUITE_TOTAL ? ordinal : undefined;
};

// Standalone board adapters get the same asynchronous header policy as the
// live dashboard: earliest active position, then latest retained activity.
export const headerOrdinalForModels = (models: readonly TruthModelView[], runStatus: TruthRunStatus): number | undefined => {
    if (runStatus === 'idle') return undefined;
    const active = models
        .map(activeOrdinalForModel)
        .filter((ordinal): ordinal is number => ordinal !== undefined);
    if (active.length > 0) return Math.min(...active);

    let latestOrdinal: number | undefined;
    let latestActivity = -Infinity;
    for (const model of models) {
        const value = finiteNumber(model.lastTaskId);
        if (value === undefined) continue;
        const ordinal = Math.trunc(value);
        if (ordinal < 1 || ordinal > TRUTH_SUITE_TOTAL) continue;
        const activity = finiteNumber(model.lastActivity) ?? -1;
        if (latestOrdinal === undefined || activity > latestActivity) {
            latestOrdinal = ordinal;
            latestActivity = activity;
        }
    }
    return latestOrdinal;
};

const cellsForModel = (model: TruthModelView): TruthCellState[] => {
    const source = model.cells ?? model.results ?? model.taskResults ?? model.taskStates;
    if (!source) return pendingCellArray();
    if (!Array.isArray(source)) {
        return Array.from({ length: TRUTH_SUITE_TOTAL }, (_, offset) =>
            normalizeState(source[offset + 1] ?? source[offset])
        );
    }
    // A 201-entry array is explicitly one-based; the normal 200-entry array is
    // zero-based. This also makes adapter migration unambiguous.
    const oneBased = source.length > TRUTH_SUITE_TOTAL;
    return Array.from({ length: TRUTH_SUITE_TOTAL }, (_, offset) =>
        normalizeState(source[oneBased ? offset + 1 : offset])
    );
};

const correctCountForModel = (model: TruthModelView, cells: TruthCellState[]): number => {
    const supplied = finiteNumber(model.correctCount) ?? finiteNumber(model.correct);
    if (supplied !== undefined) return clamp(Math.trunc(supplied), 0, TRUTH_SUITE_TOTAL);
    const actualCorrect = cells.filter((state) => state === 'correct').length;
    if (actualCorrect > 0 || !finiteNumber(model.accuracy)) return actualCorrect;
    // Some adapters already have a ratio/percentage but no count. Convert it
    // back to the fixed suite count rather than using a second denominator.
    const accuracy = finiteNumber(model.accuracy)!;
    const ratio = accuracy > 1 ? accuracy / 100 : accuracy;
    return clamp(Math.round(ratio * TRUTH_SUITE_TOTAL), 0, TRUTH_SUITE_TOTAL);
};

const recentForModel = (model: TruthModelView, cells: TruthCellState[]): TruthResultState[] => {
    const supplied = model.recentResults ?? model.recent;
    const recent = supplied
        ? supplied.map(normalizeState).slice(0, 7)
        : cells.filter((state) => state !== 'pending').slice(-7);
    return Array.from({ length: 7 }, (_, index) => recent[index] ?? 'pending');
};

const formatCount = (value: number | undefined): string =>
    value === undefined ? '—' : TOKEN_FORMATTER.format(Math.trunc(value));

const formatAccuracy = (correctCount: number): string => {
    const percentage = (correctCount / TRUTH_SUITE_TOTAL) * 100;
    return Number.isInteger(percentage) ? `${percentage}%` : `${percentage.toFixed(1)}%`;
};

const formatOrdinal = (ordinal: number): string => String(clamp(Math.trunc(ordinal), 0, TRUTH_SUITE_TOTAL)).padStart(3, '0');

const difficultyForOrdinal = (ordinal: number): string | undefined => {
    if (ordinal < 51 || ordinal > 100) return undefined;
    if (ordinal <= 62) return 'Easy';
    if (ordinal <= 77) return 'Medium';
    return 'Hard';
};

// ── Inline SVG icons ─────────────────────────────────────────────────────────
// Icons are local SVG markup, so the board adds no icon or network dependency.
const CheckIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="none" aria-hidden="true">
        <path d="m2.2 6.2 2.3 2.3 5.3-5.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);
const CrossIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="none" aria-hidden="true">
        <path d="m3 3 6 6m0-6-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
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
        <path d="M6 4.5v2.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="6" cy="8.7" r=".65" fill="currentColor" />
    </svg>
);
const RunningIcon = () => (
    <svg viewBox="0 0 12 12" width="9" height="9" fill="currentColor" aria-hidden="true">
        <circle cx="6" cy="6" r="2.4" />
    </svg>
);

const ResultIcon = ({ state }: { state: TruthCellState }) => {
    if (state === 'correct') return <CheckIcon />;
    if (state === 'incorrect') return <CrossIcon />;
    if (state === 'limit') return <LimitIcon />;
    if (state === 'error') return <ErrorIcon />;
    if (state === 'running') return <RunningIcon />;
    return null;
};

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

const SuiteProgress = ({ models, cellsByModel }: { models: readonly TruthModelView[]; cellsByModel: Map<string, TruthCellState[]> }) => (
    <ProgressSummary
        className="truth-progress-summary"
        aria-label="Suite progress by category"
        md={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}
    >
        {TRUTH_CATEGORIES.map((category) => {
            const states = Array.from({ length: TRUTH_CATEGORY_SIZE }, (_, offset) => {
                const ordinal = category.start + offset;
                const modelStates = models.map((model) => cellsByModel.get(model.id)?.[ordinal - 1] ?? 'pending');
                if (modelStates.length === 0) return 'pending' as TruthCellState;
                if (modelStates.includes('running')) return 'running' as TruthCellState;
                if (modelStates.includes('error')) return 'error' as TruthCellState;
                if (modelStates.includes('incorrect')) return 'incorrect' as TruthCellState;
                if (modelStates.includes('limit')) return 'limit' as TruthCellState;
                if (modelStates.includes('correct')) return 'correct' as TruthCellState;
                return 'pending' as TruthCellState;
            });
            const correct = states.filter((state) => state === 'correct').length;
            const label = `${category.label} progress, tasks ${category.start}–${category.end}: ${correct} correct positions`;
            return (
                <ProgressCategory key={category.key} className="truth-progress-category" data-category={category.key}>
                    <VisuallyHidden>{label}</VisuallyHidden>
                    <ProgressTrack
                        className="truth-progress-track"
                        role="img"
                        aria-label={label}
                        title={label}
                    >
                        {states.map((state, offset) => (
                            <span
                                key={`${category.key}-progress-${offset}`}
                                className={`truth-progress-segment truth-progress-segment--${state}`}
                                data-truth-progress-segment="true"
                                data-state={state}
                                aria-hidden="true"
                            />
                        ))}
                    </ProgressTrack>
                </ProgressCategory>
            );
        })}
    </ProgressSummary>
);

const DifficultyBreakdown = () => (
    <DifficultyStrip
        className="truth-difficulty-strip"
        aria-label="Coding difficulty segments: Easy 12 cells, Medium 15 cells, Hard 23 cells"
    >
        {CODING_DIFFICULTIES.map((difficulty) => (
            <DifficultySegment
                key={difficulty.key}
                className={`truth-difficulty-segment truth-difficulty-segment--${difficulty.key}`}
                data-cell-count={difficulty.count}
                data-start={difficulty.start}
                data-end={difficulty.end}
                aria-label={`${difficulty.label}: ${difficulty.count} cells`}
                title={`${difficulty.label}: ${difficulty.count} cells, tasks ${difficulty.start}–${difficulty.end}`}
            >
                <span>{`${difficulty.label} ${difficulty.count}`}</span>
            </DifficultySegment>
        ))}
    </DifficultyStrip>
);

const CategoryResults = ({
    category,
    models,
    tasks,
    cellsByModel,
    currentOrdinal,
    runStatus,
    onSelectResult
}: {
    category: TruthCategory;
    models: readonly TruthModelView[];
    tasks: readonly TruthTaskView[];
    cellsByModel: Map<string, TruthCellState[]>;
    currentOrdinal: number;
    runStatus: TruthRunStatus;
    onSelectResult?: (selection: TruthResultSelection) => void;
}) => {
    const heading = `${category.label} ${category.start}–${category.end}`;
    return (
        <CategoryGroup
            className="truth-category-group"
            data-category={category.key}
            data-testid={`truth-category-${category.key}`}
            aria-labelledby={`truth-category-heading-${category.key}`}
        >
            <div className="truth-category-heading-row">
                <h3 id={`truth-category-heading-${category.key}`} className="truth-category-heading" aria-label={heading}>
                    {heading}
                </h3>
                <span className="truth-category-count">50</span>
            </div>
            {category.key === 'coding' ? <DifficultyBreakdown /> : null}
            <CategoryRows className="truth-category-rows">
                {models.length === 0 ? (
                    <div className="truth-category-empty">No model results</div>
                ) : (
                    models.map((model) => {
                        const cells = cellsByModel.get(model.id) ?? pendingCellArray();
                        return (
                            <ResultModelRow
                                className="truth-result-model-row"
                                key={`${category.key}-${model.id}`}
                                data-model-id={model.id}
                            >
                                <ResultModelLabel className="truth-result-model-label" title={model.label}>
                                    {model.label}
                                </ResultModelLabel>
                                <CellTrack
                                    className="truth-cell-track"
                                    // One-pixel gutters preserve usable bar width
                                    // inside each of the four wide-desktop groups.
                                    xl={{ gap: 1 }}
                                    role="group"
                                    aria-label={`${model.label} ${category.label} tasks ${category.start}–${category.end}`}
                                >
                                    {Array.from({ length: TRUTH_CATEGORY_SIZE }, (_, offset) => {
                                        const ordinal = category.start + offset;
                                        const task = taskForOrdinal(tasks, ordinal);
                                        const state = cells[ordinal - 1] ?? 'pending';
                                        const activeOrdinal = activeOrdinalForModel(model);
                                        // Current outlines belong to the row's own
                                        // active record, not to the shared header.
                                        const rowCurrentOrdinal = activeOrdinal ??
                                            (models.length === 1 && runStatus === 'running' ? currentOrdinal : undefined);
                                        const isCurrent = rowCurrentOrdinal === ordinal;
                                        const difficulty = task.difficulty ?? difficultyForOrdinal(ordinal);
                                        const label = `${model.label}, task ${ordinal} (${task.title}), ${task.category ?? category.label}: ${STATE_LABELS[state]}`;
                                        const select = () => {
                                            if (!onSelectResult) return;
                                            onSelectResult({ modelId: model.id, taskId: ordinal, model, task, state, category: task.category ?? category.label });
                                        };
                                        return (
                                            <TruthResultCell
                                                type="button"
                                                key={`${model.id}-${category.key}-${ordinal}`}
                                                className={`truth-result-cell truth-result-cell--${state}${isCurrent ? ' truth-result-cell--current' : ''}${onSelectResult ? '' : ' truth-result-cell--static'}`}
                                                data-truth-cell="true"
                                                data-testid={`truth-cell-${model.id}-${ordinal}`}
                                                data-model-id={model.id}
                                                data-task-id={ordinal}
                                                data-category={category.key}
                                                data-difficulty={difficulty}
                                                data-state={state}
                                                aria-label={label}
                                                aria-current={isCurrent ? 'step' : undefined}
                                                aria-disabled={!onSelectResult}
                                                tabIndex={onSelectResult ? 0 : -1}
                                                title={label}
                                                onClick={select}
                                                onKeyDown={(event) => {
                                                    // Native buttons already click on Enter/Space; preventDefault makes
                                                    // that behavior explicit and consistent in happy-dom as well.
                                                    const isActivationKey = event.key === 'Enter' || event.key === ' ' || event.key === 'Space' || event.key === 'Spacebar';
                                                    if (onSelectResult && isActivationKey) {
                                                        event.preventDefault();
                                                        select();
                                                    }
                                                }}
                                            >
                                                {/* Narrow color bars remain legible at 50-cell density;
                                                    title/aria-label carry the full state description. */}
                                                <span className="truth-result-cell-bar" aria-hidden="true" />
                                            </TruthResultCell>
                                        );
                                    })}
                                </CellTrack>
                            </ResultModelRow>
                        );
                    })
                )}
            </CategoryRows>
        </CategoryGroup>
    );
};

const ModelComparisonRow = ({
    model,
    index,
    cells,
    currentOrdinal,
    runStatus
}: {
    model: TruthModelView;
    index: number;
    cells: TruthCellState[];
    currentOrdinal: number;
    runStatus: TruthRunStatus;
}) => {
    const accent = model.accentColor ?? model.accent ?? model.color ?? DEFAULT_ACCENTS[index % DEFAULT_ACCENTS.length];
    const cumulative = finiteNumber(model.cumulativeCompletionTokens) ??
        finiteNumber(model.cumulativeTokens) ??
        finiteNumber(model.cumulativeOutputTokens) ??
        finiteNumber(model.completionTokens);
    const currentTokens = finiteNumber(model.currentQuestionTokens) ??
        finiteNumber(model.currentQuestionOutputTokens) ??
        finiteNumber(model.questionTokens) ??
        finiteNumber(model.currentTokens);
    const correctCount = correctCountForModel(model, cells);
    const accuracy = formatAccuracy(correctCount);
    const activeOrdinal = activeOrdinalForModel(model);
    const rowCurrentOrdinal = activeOrdinal ?? currentOrdinal;
    const currentState = rowCurrentOrdinal > 0 ? cells[rowCurrentOrdinal - 1] : 'pending';
    const explicitStatus = model.currentQuestionStatus ?? model.currentStatus ?? model.status;
    // Never let a stale adapter status contradict the row's active cell.
    const inferredStatus = activeOrdinal !== undefined
        ? `Generating task ${activeOrdinal}`
        : explicitStatus ??
        (runStatus === 'running' || (runStatus === 'idle' && currentState === 'running')
            ? 'Generating'
            : runStatus === 'complete'
              ? 'Complete'
              : runStatus === 'stopped'
                ? 'Stopped'
                : runStatus === 'error'
                  ? 'Error'
                  : currentState === 'running'
                    ? 'Generating'
                    : 'Ready');
    // activeTaskId is the row's source of truth; the global running flag is
    // only a fallback for legacy single-model view models.
    const active = activeOrdinal !== undefined ||
        (currentOrdinal > 0 && currentState === 'running' && (runStatus === 'running' || runStatus === 'idle')) ||
        /generat|running|active/i.test(inferredStatus);
    const progress = `${(correctCount / TRUTH_SUITE_TOTAL) * 100}%`;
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
                title="Current-question completion/output tokens. ~ marks a streamed character estimate."
            >
                <span className="truth-current-token">{active && currentTokens !== undefined ? `+${model.currentTokenEstimate ? '~' : ''}${formatCount(currentTokens)}` : currentTokens !== undefined ? `${model.currentTokenEstimate ? '~' : ''}${formatCount(currentTokens)}` : '—'}</span>
                <span className="truth-question-caption">output tokens</span>
            </div>
            <div className="truth-result-cell-column" role="cell">
                <ProgressBar
                    className="truth-progress-bar"
                    role="progressbar"
                    aria-label={`${model.label} correct answers`}
                    aria-valuemin={0}
                    aria-valuemax={TRUTH_SUITE_TOTAL}
                    aria-valuenow={correctCount}
                    title={`${correctCount} of ${TRUTH_SUITE_TOTAL} correct`}
                >
                    <ProgressFill progress={progress} accent={accent} className="truth-progress-fill">
                        <ProgressMarker className="truth-progress-marker" aria-hidden="true" />
                    </ProgressFill>
                </ProgressBar>
                <span className="truth-result-status" data-testid={`truth-status-${model.id}`}>{inferredStatus}</span>
            </div>
            <div className="truth-accuracy-cell" role="cell" data-testid={`truth-accuracy-${model.id}`} data-mobile-label="Accuracy">
                <strong className="truth-accuracy-value" data-accuracy={(correctCount / TRUTH_SUITE_TOTAL) * 100} aria-label={`${accuracy} accuracy`}>
                    {accuracy}
                </strong>
                <span className="truth-accuracy-detail">{correctCount} / {TRUTH_SUITE_TOTAL}</span>
            </div>
        </div>
    );
};

// ── Public board ─────────────────────────────────────────────────────────────
export const TruthBoard = React.memo((props: TruthBoardProps) => {
    const {
        tasks = [],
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
        onSelectResult
    } = props;

    // Props are the only source of execution state. No timers, random values,
    // or provider subscriptions are introduced by this presentational module.
    const runStatus = runStatusProp ?? status ?? 'idle';
    const currentTaskObject = typeof currentTask === 'object' && currentTask !== null ? currentTask : undefined;
    const currentTaskObjectId = currentTaskObject?.id;
    const currentTaskCatalogIndex = currentTaskObjectId === undefined
        ? -1
        : tasks.findIndex((task) => task.id === currentTaskObjectId);
    const currentTaskOrdinal = currentTaskObject
        ? isZeroBasedTaskCatalog(tasks) && currentTaskCatalogIndex >= 0
            ? currentTaskCatalogIndex + 1
            : currentTaskObject.id
        : undefined;
    // Omitted header props allow standalone multi-model boards to apply the
    // same per-model policy; an explicit null still means “no active task”.
    const hasExplicitHeader = currentTask !== undefined || currentQuestionOrdinal !== undefined ||
        currentQuestion !== undefined || currentTaskId !== undefined;
    const inferredHeaderOrdinal = hasExplicitHeader ? undefined : headerOrdinalForModels(models, runStatus);
    const requestedOrdinal = currentQuestionOrdinal ?? currentQuestion ??
        (currentTaskObject ? currentTaskOrdinal : typeof currentTask === 'number' ? currentTask : undefined) ??
        currentTaskId ?? inferredHeaderOrdinal;
    const requestedNumber = finiteNumber(requestedOrdinal);
    const currentOrdinal = requestedNumber === undefined ? 0 : clamp(Math.trunc(requestedNumber), 0, TRUTH_SUITE_TOTAL);
    const explicitTask = currentTaskObject
        ? normalizeTaskView(
              { ...currentTaskObject, id: currentTaskOrdinal ?? currentTaskObject.id },
              currentTaskOrdinal ?? currentTaskObject.id
          )
        : typeof currentTask === 'number'
          ? taskForOrdinal(tasks, currentTask)
          : currentTaskId !== undefined
            ? taskForOrdinal(tasks, currentTaskId)
            : undefined;
    // Supplying an ordinal is enough to identify a task in a partially loaded
    // catalog; an explicit null remains the no-active-task state.
    const activeTask = currentTask === null && currentTaskId === undefined
        ? null
        : explicitTask ?? (currentOrdinal > 0 ? taskForOrdinal(tasks, currentOrdinal) : null);
    const activeOrdinal = finiteNumber(activeTask?.id);
    const displayOrdinal = currentOrdinal > 0
        ? currentOrdinal
        : activeOrdinal === undefined
          ? 0
          : clamp(Math.trunc(activeOrdinal), 0, TRUTH_SUITE_TOTAL);
    const cellsByModel = new Map<string, TruthCellState[]>(
        models.map((model) => {
            const cells = cellsForModel(model);
            const activeOrdinal = activeOrdinalForModel(model);
            // Explicit per-model activity works independently of the header.
            // The old global-header behavior remains only for one-model
            // adapters that predate activeTaskId.
            const legacyOrdinal = models.length === 1 && activeOrdinal === undefined && runStatus === 'running'
                ? displayOrdinal
                : undefined;
            const runningOrdinal = activeOrdinal ?? legacyOrdinal;
            if (
                runningOrdinal !== undefined &&
                runningOrdinal > 0 &&
                (activeOrdinal !== undefined || cells[runningOrdinal - 1] === 'pending')
            ) {
                // An explicit active record wins over a stale terminal cell;
                // legacy global-header fallback still never overwrites results.
                cells[runningOrdinal - 1] = 'running';
            }
            return [model.id, cells] as const;
        })
    );
    const headerSubtitle = subtitle ?? suiteSubtitle ?? modelSubtitle ??
        (modelLabel && suiteLabel ? `${modelLabel} / ${suiteLabel}` : modelLabel ?? suiteLabel ?? 'Benchmark suite');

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
                            aria-label={`Current question ${displayOrdinal} of ${TRUTH_SUITE_TOTAL}`}
                            aria-live="polite"
                            aria-atomic="true"
                        >
                            <span data-testid="truth-current-question-ordinal">{formatOrdinal(displayOrdinal)}</span>
                            <span className="truth-counter-total">{` / ${TRUTH_SUITE_TOTAL}`}</span>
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
                                disabled={runDisabled}
                                aria-disabled={runDisabled}
                                title={runDisabled ? runDisabledReason ?? 'Select at least one loaded model.' : undefined}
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

                <SuiteProgress models={models} cellsByModel={cellsByModel} />

                <TaskHeader className="truth-task-header">
                    <Breadcrumb className="truth-breadcrumb" aria-label="Breadcrumb">
                        {`${activeTask?.category ?? 'Benchmark'} / ${activeTask?.sectionLabel ?? 'Suite'} / ${activeTask ? `#${activeTask.id}` : '—'}`}
                    </Breadcrumb>
                    <TaskTitle className="truth-task-title">{activeTask?.title ?? 'No active task'}</TaskTitle>
                    {activeTask ? (
                        <div className="truth-task-meta">
                            {activeTask.difficulty ? <span className="truth-difficulty-badge">{activeTask.difficulty}</span> : null}
                            <span>Question {activeTask.id} of {TRUTH_SUITE_TOTAL}</span>
                        </div>
                    ) : null}
                </TaskHeader>

                <ComparisonCard className="truth-comparison-card" aria-labelledby="truth-comparison-title">
                    <PanelHeader className="truth-panel-header">
                        <div>
                            <PanelTitle id="truth-comparison-title">Model comparison</PanelTitle>
                            <PanelSubtitle>Completion/output tokens (~ = streamed estimate) and fixed-suite accuracy</PanelSubtitle>
                        </div>
                    </PanelHeader>
                    <div className="truth-comparison-table" role="table" aria-label="Model comparison">
                        <div className="truth-comparison-header" role="row">
                            <div role="columnheader">Model</div>
                            <div role="columnheader">Cumulative tokens</div>
                            <div role="columnheader">This question</div>
                            <div role="columnheader">Result</div>
                            <div role="columnheader">Accuracy</div>
                        </div>
                        {models.length === 0 ? (
                            <div role="row">
                                <div role="cell" aria-colspan={5}>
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
                                    // Multi-model rows never inherit the header's
                                    // outline/token position without activeTaskId.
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
                            <PanelSubtitle>Every question, grouped by the fixed 200-task suite</PanelSubtitle>
                        </div>
                        <div className="truth-legend" aria-label="Result state legend">
                            <span className="truth-legend-item truth-legend-item--correct"><CheckIcon />Correct</span>
                            <span className="truth-legend-item truth-legend-item--incorrect"><CrossIcon />Incorrect</span>
                            <span className="truth-legend-item truth-legend-item--limit"><LimitIcon />Limit hit</span>
                            <span className="truth-legend-item truth-legend-item--error"><ErrorIcon />Execution error</span>
                        </div>
                    </PanelHeader>
                    <ResultsScroll className="truth-results-scroll">
                        <ResultsGrid
                            className="truth-results-grid"
                            md={{
                                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                                gridAutoRows: 'minmax(0, 1fr)',
                                alignContent: 'stretch'
                            }}
                            xl={{
                                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                                gridAutoRows: 'minmax(0, 1fr)',
                                alignContent: 'stretch'
                            }}
                        >
                            {TRUTH_CATEGORIES.map((category) => (
                                <CategoryResults
                                    key={category.key}
                                    category={category}
                                    models={models}
                                    tasks={tasks}
                                    cellsByModel={cellsByModel}
                                    currentOrdinal={displayOrdinal}
                                    runStatus={runStatus}
                                    onSelectResult={onSelectResult}
                                />
                            ))}
                        </ResultsGrid>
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
    TruthCellState,
    TruthModelView,
    TruthResultSelection,
    TruthResultState,
    TruthRunStatus,
    TruthTaskView
} from './types';
