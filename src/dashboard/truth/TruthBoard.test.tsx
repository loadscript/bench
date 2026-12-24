// dashboard/truth/TruthBoard.test.tsx — deterministic plugin-catalog contracts.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { TruthSuiteMetadata } from '../../truth/types';
import { TruthBoard } from './TruthBoard';
import type {
    TruthCellState,
    TruthModelView,
    TruthTaskView,
} from './types';

const makeTask = (
    id: string,
    category: string,
    difficulty: 'Easy' | 'Medium' | 'Hard' = 'Medium',
): TruthTaskView => ({
    id,
    title: `Question ${id}`,
    prompt: `Prompt for ${id}`,
    category,
    sectionLabel: `${category} · Plugin section`,
    difficulty,
});

// Loaded order is deliberately interleaved. Suite descriptors, not array
// ranges, determine card order and titles; quantum has no descriptor and must
// still flow through as a future plugin category.
const tasks: TruthTaskView[] = [
    makeTask('science-1', 'science', 'Hard'),
    makeTask('math-1', 'math', 'Easy'),
    makeTask('english-1', 'english'),
    makeTask('science-2', 'science', 'Easy'),
    makeTask('tool-usage-1', 'tool-usage'),
    makeTask('math-2', 'math'),
    makeTask('javascript-1', 'javascript', 'Easy'),
    makeTask('typescript-1', 'typescript'),
    makeTask('python-1', 'python', 'Hard'),
    makeTask('rust-1', 'rust', 'Easy'),
    makeTask('java-1', 'java'),
    makeTask('science-3', 'science', 'Hard'),
    makeTask('quantum-1', 'quantum', 'Easy'),
];

const suite = {
    categories: [
        { id: 'java', title: 'Java', section: 'Java plugins', order: 9 },
        { id: 'math', title: 'Math', section: 'AIME-style', order: 1 },
        { id: 'science', title: 'Science', section: 'Original science', order: 3 },
        { id: 'english', title: 'English', section: 'Writing', order: 2 },
        { id: 'tool-usage', title: 'Tool Usage', section: 'Simulated tools', order: 4 },
        { id: 'javascript', title: 'JavaScript', section: 'JavaScript plugins', order: 5 },
        { id: 'typescript', title: 'TypeScript', section: 'TypeScript plugins', order: 6 },
        { id: 'python', title: 'Python', section: 'Python plugins', order: 7 },
        { id: 'rust', title: 'Rust', section: 'Rust plugins', order: 8 },
    ],
} as unknown as TruthSuiteMetadata;

const pendingRecord = (): Record<string, TruthCellState> =>
    Object.fromEntries(
        tasks.map((task) => [task.id, 'pending' as TruthCellState] as const),
    );

const makeModel = (id: string, label: string): TruthModelView => {
    const cells = pendingRecord();
    const recentResults: TruthCellState[] = ['correct', 'incorrect', 'limit', 'error', 'running', 'correct', 'pending'];
    if (id === 'alpha') {
        cells['math-1'] = 'correct';
        cells['english-1'] = 'correct';
        cells['science-1'] = 'limit';
        cells['tool-usage-1'] = 'error';
        cells['math-2'] = 'running';
    } else {
        cells['science-2'] = 'correct';
        cells['typescript-1'] = 'running';
    }
    return {
        id,
        label,
        accentColor: '#5eead4',
        cells,
        recentResults,
        cumulativeCompletionTokens: id === 'alpha' ? 123456 : 42,
        currentQuestionTokens: id === 'alpha' ? 1870 : undefined,
        currentQuestionDurationMs: id === 'alpha' ? 250 : undefined,
        currentQuestionStatus: id === 'alpha' ? 'Generating question 6' : 'Generating question 8',
        activeTaskId: id === 'alpha' ? 'math-2' : 'typescript-1',
        lastTaskId: id === 'alpha' ? 'math-2' : 'typescript-1',
        lastActivity: id === 'alpha' ? 2 : 1,
        elapsedMs: id === 'alpha' ? 1500 : 2000,
        elapsedIsFinal: id === 'alpha',
        categoryElapsedMs: id === 'alpha'
            ? { math: 1250, science: 750 }
            : { typescript: 400 },
    };
};

const renderBoard = (props: Partial<React.ComponentProps<typeof TruthBoard>> = {}) =>
    render(
        <TruthBoard
            tasks={tasks}
            suite={suite}
            models={[makeModel('alpha', 'Alpha'), makeModel('beta', 'Beta')]}
            subtitle="Discovered test suite"
            currentTask={tasks.find((task) => task.id === 'math-2')}
            currentQuestion={6}
            runStatus="running"
            {...props}
        />,
    );

afterEach(() => {
    cleanup();
});

describe('TruthBoard dynamic plugin view', () => {
    it('renders uneven discovered categories and one row per model with exact metrics', () => {
        const { container } = renderBoard();

        expect(screen.getByTestId('truth-current-question').textContent).toBe('006 / 13');
        expect(screen.queryByText('Question 6 of 13')).toBeNull();
        expect(screen.getByRole('heading', { name: 'Agentic Benchmark', level: 1 })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Truth Benchmark' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Question math-2' })).toBeNull();
        expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
        expect(screen.queryByText('Math / #math-2')).toBeNull();
        expect(document.querySelector('.truth-task-header')).toBeNull();
        expect(screen.getByRole('heading', { name: 'Model comparison' })).toBeTruthy();
        expect(container.querySelector('.truth-comparison-card')?.previousElementSibling?.classList.contains('truth-header')).toBe(true);
        expect(screen.queryByText('AIME-style')).toBeNull();
        expect(screen.queryByText('Original science')).toBeNull();
        expect(screen.queryByText('Simulated tools')).toBeNull();
        expect(screen.queryByText(/Plugin section/)).toBeNull();
        expect(screen.getByTestId('truth-current-tokens-alpha').querySelector('[role="progressbar"]')).toBeNull();
        expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
        expect(screen.queryByLabelText('Suite progress by category')).toBeNull();
        expect(container.querySelectorAll('.truth-progress-summary, .truth-progress-track, .truth-progress-bar, .truth-progress-fill, .truth-progress-marker, .truth-progress-segment')).toHaveLength(0);
        expect(container.querySelectorAll('[data-truth-progress-segment="true"]')).toHaveLength(0);
        expect(screen.getByTestId('truth-model-row-alpha').querySelector('.truth-result-cell-column')?.children).toHaveLength(1);
        const comparisonTable = container.querySelector('.truth-comparison-table');
        expect(comparisonTable?.tagName).toBe('TABLE');
        expect(comparisonTable?.querySelectorAll('colgroup col')).toHaveLength(6);
        expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
            'Model',
            'Cumulative tokens',
            'This question',
            'Result',
            'Elapsed',
            'Accuracy',
        ]);
        const expectedMobileLabels = [
            'Cumulative tokens',
            'This question',
            'Result',
            'Elapsed',
            'Accuracy',
        ];
        for (const row of container.querySelectorAll('.truth-comparison-row')) {
            expect(row.querySelectorAll('[role="cell"]')).toHaveLength(6);
            expect(
                Array.from(row.querySelectorAll('[data-mobile-label]')).map((cell) =>
                    cell.getAttribute('data-mobile-label'),
                ),
            ).toEqual(expectedMobileLabels);
            expect(row.querySelector('.truth-result-cell-column')?.getAttribute('data-mobile-label')).toBe('Result');
        }
        expect(screen.getByText('Question results')).toBeTruthy();
        expect(screen.queryByText('Completion/output tokens (~ = streamed estimate) and discovered-suite accuracy')).toBeNull();
        expect(screen.queryByText('Every discovered question, grouped by plugin category')).toBeNull();

        const headings = Array.from(container.querySelectorAll('.truth-category-heading')).map(
            (element) => element.textContent,
        );
        expect(headings).toEqual([
            'Math',
            'English',
            'Science',
            'Tool Usage',
            'JavaScript',
            'TypeScript',
            'Python',
            'Rust',
            'Java',
            'Quantum',
        ]);
        expect(screen.queryByText('Coding')).toBeNull();
        expect(screen.queryByText('Math 1–50')).toBeNull();

        expect(container.querySelectorAll('.truth-comparison-row')).toHaveLength(2);
        expect(container.querySelectorAll('.truth-result-model-row')).toHaveLength(20);
        expect(container.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(26);
        const expectedCategoryCounts: Record<string, number> = {
            math: 4,
            english: 2,
            science: 6,
            'tool-usage': 2,
            javascript: 2,
            typescript: 2,
            python: 2,
            rust: 2,
            java: 2,
            quantum: 2,
        };
        for (const [category, count] of Object.entries(expectedCategoryCounts)) {
            expect(screen.getByTestId(`truth-category-${category}`).querySelectorAll('[data-truth-cell="true"]')).toHaveLength(count);
        }

        expect(screen.getByTestId('truth-cumulative-alpha').textContent).toBe('123,456');
        expect(screen.getByTestId('truth-current-tokens-alpha').querySelector('.truth-current-token')?.textContent).toBe('+1,870');
        expect(screen.getByTestId('truth-current-tokens-alpha').querySelector('.truth-question-caption')?.textContent).toBe('250 ms · output tokens');
        expect(screen.getByTestId('truth-accuracy-alpha').querySelector('.truth-accuracy-value')?.textContent).toBe('15.4%');
        expect(screen.getByTestId('truth-accuracy-alpha').querySelector('.truth-accuracy-detail')?.textContent).toBe('2 / 13');
        expect(screen.getByTestId('truth-accuracy-beta').querySelector('.truth-accuracy-value')?.textContent).toBe('7.7%');
        expect(screen.getByTestId('truth-accuracy-beta').querySelector('.truth-accuracy-detail')?.textContent).toBe('1 / 13');
        expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Generating question 6');
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Generating question 8');

        expect(screen.getByTestId('truth-elapsed-alpha').textContent).toBe('1.5swall elapsed');
        expect(screen.getByTestId('truth-elapsed-alpha').getAttribute('data-elapsed-kind')).toBe('wall');
        expect(screen.getByTestId('truth-elapsed-beta').textContent).toBe('2srecorded question sum');
        expect(screen.getByTestId('truth-category-elapsed-math-alpha').textContent).toBe('1.25s');
        expect(screen.getByTestId('truth-category-elapsed-science-alpha').textContent).toBe('750 ms');
        expect(screen.getByTestId('truth-category-elapsed-typescript-beta').textContent).toBe('400 ms');
        expect(screen.getByTestId('truth-category-correct-math-alpha').textContent).toBe('1 / 2 correct');

        const math = screen.getByTestId('truth-category-math');
        expect(math.querySelector('.truth-category-count')?.textContent).toBe('2');
        expect(math.querySelector('.truth-category-count')?.getAttribute('aria-label')).toBe('2 questions');
        expect(container.querySelectorAll('.truth-difficulty-strip, .truth-difficulty-segment, .truth-difficulty-badge')).toHaveLength(0);
        expect(math.querySelectorAll('[data-cell-count]')).toHaveLength(0);
        expect(screen.queryByText('Easy 1')).toBeNull();
        expect(screen.queryByText('Medium 1')).toBeNull();
        expect(screen.queryByText('Hard 1')).toBeNull();
        expect(screen.queryByText('Easy')).toBeNull();
        expect(screen.queryByText('Medium')).toBeNull();
        expect(screen.queryByText('Hard')).toBeNull();
        expect(screen.getByTestId('truth-cell-alpha-math-2').getAttribute('data-task-id')).toBe('math-2');
        expect(screen.getByTestId('truth-cell-alpha-math-2').getAttribute('data-difficulty')).toBe('Medium');
        expect(screen.getByTestId('truth-cell-alpha-math-2').getAttribute('data-state')).toBe('running');
        expect(screen.getByTestId('truth-cell-alpha-math-2').getAttribute('aria-label')).toBe(
            'Alpha, question 6 (Question math-2), Math: Running',
        );
        expect(container.querySelectorAll('[data-truth-cell="true"] .truth-result-cell-bar')).toHaveLength(26);
    });

    it('emits stable string selections from pointer and keyboard and keeps controls operable', () => {
        const onSelectResult = vi.fn();
        const onStop = vi.fn();
        const onSettings = vi.fn();
        renderBoard({ onSelectResult, onStop, onSettings });

        const cell = screen.getByTestId('truth-cell-alpha-math-2');
        fireEvent.click(cell);
        expect(onSelectResult).toHaveBeenLastCalledWith(
            expect.objectContaining({
                modelId: 'alpha',
                taskId: 'math-2',
                state: 'running',
                category: 'Math',
                task: expect.objectContaining({ id: 'math-2', title: 'Question math-2' }),
            }),
        );
        fireEvent.keyDown(cell, { key: 'Enter' });
        fireEvent.keyDown(cell, { key: ' ' });
        expect(onSelectResult).toHaveBeenCalledTimes(3);

        fireEvent.click(screen.getByRole('button', { name: 'Stop benchmark' }));
        expect(onStop).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        expect(onSettings).toHaveBeenCalledTimes(1);
    });

    it('derives future category labels from tasks without a Math fallback', () => {
        const futureTasks = [makeTask('future-q', 'quantum-computing', 'Easy')];
        const model = makeModel('alpha', 'Alpha');
        model.cells = { 'future-q': 'correct' };
        model.activeTaskId = undefined;
        model.currentQuestionStatus = undefined;
        model.elapsedMs = 0;
        model.elapsedIsFinal = true;
        model.categoryElapsedMs = { 'quantum-computing': 0 };
        render(
            <TruthBoard
                tasks={futureTasks}
                models={[model]}
                runStatus="complete"
                onRun={vi.fn()}
            />,
        );

        expect(screen.getByRole('heading', { name: 'Quantum Computing' })).toBeTruthy();
        expect(screen.queryByTestId('truth-category-math')).toBeNull();
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 1');
        expect(screen.getByTestId('truth-accuracy-alpha').querySelector('.truth-accuracy-detail')?.textContent).toBe('1 / 1');
        expect(screen.getByTestId('truth-cell-alpha-future-q').getAttribute('data-state')).toBe('correct');
    });

    it('disables Run and renders deliberate empty suite and empty model states', () => {
        const onRun = vi.fn();
        const { rerender } = render(<TruthBoard tasks={[]} models={[]} onRun={onRun} runStatus="idle" />);

        expect(screen.getByRole('heading', { name: 'No questions discovered' })).toBeTruthy();
        expect(screen.getByText('No questions discovered. Inject a suite with tasks to populate question results.')).toBeTruthy();
        expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
        expect(screen.queryByText('Agentic Benchmark / —')).toBeNull();
        expect(document.querySelector('.truth-header-subtitle')).toBeNull();
        expect(screen.queryByText(/Discovered plugin suite ·/)).toBeNull();
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 0');
        expect((screen.getByRole('button', { name: 'Run benchmark' }) as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        expect(onRun).not.toHaveBeenCalled();
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);

        rerender(
            <TruthBoard
                tasks={[makeTask('math-only', 'math')]}
                models={[]}
                runStatus="idle"
                onRun={onRun}
            />,
        );
        expect(screen.getByText('No models selected. Choose a model to compare benchmark results.')).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'No active task' })).toBeNull();
        expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
        expect(screen.queryByText('Agentic Benchmark / —')).toBeNull();
        expect(document.querySelector('.truth-task-header')).toBeNull();
        expect(screen.getByTestId('truth-category-math')).toBeTruthy();
        expect(screen.getByText('No model results')).toBeTruthy();
        expect((screen.getByRole('button', { name: 'Run benchmark' }) as HTMLButtonElement).disabled).toBe(true);
        expect(document.querySelectorAll('.truth-result-model-row')).toHaveLength(0);
    });

    it('uses each model active task for outlines and retains the latest settled header task', () => {
        const alpha = makeModel('alpha', 'Alpha');
        const beta = makeModel('beta', 'Beta');
        alpha.activeTaskId = 'math-1';
        beta.activeTaskId = 'typescript-1';
        alpha.currentQuestionStatus = 'Generating question 2';
        beta.currentQuestionStatus = 'Generating question 8';
        const { rerender } = render(
            <TruthBoard tasks={tasks} suite={suite} models={[alpha, beta]} runStatus="running" />,
        );

        expect(screen.getByTestId('truth-current-question').textContent).toBe('002 / 13');
        expect(screen.queryByRole('heading', { name: 'Question math-1' })).toBeNull();
        expect(screen.getByTestId('truth-cell-alpha-math-1').classList.contains('truth-result-cell--current')).toBe(true);
        expect(screen.getByTestId('truth-cell-beta-typescript-1').classList.contains('truth-result-cell--current')).toBe(true);
        expect(document.querySelectorAll('.truth-result-cell--current')).toHaveLength(2);

        alpha.activeTaskId = undefined;
        beta.activeTaskId = undefined;
        alpha.lastTaskId = 'math-2';
        alpha.lastActivity = 4;
        beta.lastTaskId = 'science-3';
        beta.lastActivity = 3;
        rerender(<TruthBoard tasks={tasks} suite={suite} models={[alpha, beta]} runStatus="complete" />);
        expect(screen.getByTestId('truth-current-question').textContent).toBe('006 / 13');
        expect(screen.queryByRole('heading', { name: 'Question math-2' })).toBeNull();
        expect(document.querySelectorAll('.truth-result-cell--current')).toHaveLength(0);
    });
});
