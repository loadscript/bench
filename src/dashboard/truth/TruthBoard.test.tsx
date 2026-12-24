// dashboard/truth/TruthBoard.test.tsx — deterministic presentational contracts.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
    TruthBoard,
    type TruthCellState,
    type TruthModelView,
    type TruthTaskView
} from './index';

// Fixtures are prop-driven and stable: no random values or animation timing are
// involved. The current task is ordinal 26, matching the #26 board example.
const tasks: TruthTaskView[] = Array.from({ length: 200 }, (_, offset) => {
    const id = offset + 1;
    return {
        id,
        title: id === 26 ? 'Pairing the vertices of a regular 24-gon' : `Stable task ${id}`,
        category: id <= 50 ? 'Math' : id <= 100 ? 'Coding' : id <= 150 ? 'Science' : 'Instruction following',
        sectionLabel: id <= 50 ? 'AIME-style' : id <= 100 ? 'Functional JavaScript' : id <= 150 ? 'Original four-choice' : 'IFEval',
        difficulty: id >= 51 && id <= 100 ? (id <= 62 ? 'Easy' : id <= 77 ? 'Medium' : 'Hard') : 'Medium'
    };
});

const pendingCells = (): TruthCellState[] => Array.from({ length: 200 }, () => 'pending');

const makeModel = (id = 'alpha', label = 'Alpha'): TruthModelView => {
    const cells = pendingCells();
    cells[0] = 'correct';
    cells[1] = 'incorrect';
    cells[2] = 'limit';
    cells[3] = 'error';
    cells[25] = 'running';
    cells[50] = 'correct';
    cells[62] = 'incorrect';
    cells[77] = 'limit';
    cells[100] = 'correct';
    cells[150] = 'incorrect';
    cells[199] = 'correct';
    // Fill nineteen additional positions so the explicit 23/200 fixture is
    // internally consistent with the matrix as well as the accuracy column.
    for (let index = 4; index <= 22; index += 1) cells[index] = 'correct';
    return {
        id,
        label,
        accentColor: '#5eead4',
        cumulativeCompletionTokens: 123456,
        currentQuestionTokens: 1870,
        currentQuestionStatus: 'Generating',
        correctCount: 23,
        recentResults: ['correct', 'incorrect', 'limit', 'error', 'running', 'correct', 'pending'],
        cells
    };
};

const renderBoard = (props: Partial<React.ComponentProps<typeof TruthBoard>> = {}) =>
    render(
        <TruthBoard
            tasks={tasks}
            models={[makeModel()]}
            subtitle="Qwen 4 / Truth 200"
            currentTask={tasks[25]}
            currentQuestion={26}
            runStatus="running"
            {...props}
        />
    );

afterEach(() => {
    cleanup();
});

describe('TruthBoard presentational view', () => {
    it('renders the header, fixed ranges, 200 cells, and exact model metrics', () => {
        const { container } = renderBoard();

        expect(screen.getByRole('heading', { name: 'Truth Benchmark' })).toBeTruthy();
        expect(screen.getByText('Qwen 4 / Truth 200')).toBeTruthy();
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Running');
        expect(screen.getByTestId('truth-current-question').textContent).toBe('026 / 200');
        expect(screen.getByRole('heading', { name: 'Pairing the vertices of a regular 24-gon' })).toBeTruthy();
        expect(screen.getByText('Model comparison')).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Cumulative tokens' })).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'This question' })).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Result' })).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Accuracy' })).toBeTruthy();
        expect(screen.getByText('Question results')).toBeTruthy();

        expect(screen.getByText('Math 1–50')).toBeTruthy();
        expect(screen.getByText('Coding 51–100')).toBeTruthy();
        expect(screen.getByText('Science 101–150')).toBeTruthy();
        expect(screen.getByText('Instruction following 151–200')).toBeTruthy();

        const cells = container.querySelectorAll('[data-truth-cell="true"]');
        expect(cells).toHaveLength(200);
        for (const category of ['math', 'coding', 'science', 'instruction']) {
            const group = screen.getByTestId(`truth-category-${category}`);
            expect(group.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(50);
        }
        expect(container.querySelectorAll('[data-truth-recent="true"]')).toHaveLength(7);
        // Dense result cells are icon-free color bars; only their accessible
        // labels and titles carry state names, so narrow cells cannot clip SVG.
        expect(container.querySelectorAll('[data-truth-cell="true"] .truth-result-cell-bar')).toHaveLength(200);
        expect(container.querySelectorAll('[data-truth-cell="true"] svg')).toHaveLength(0);

        expect(screen.getByTestId('truth-cumulative-alpha').querySelector('.truth-metric-value')?.textContent).toBe('123,456');
        expect(screen.getByTestId('truth-current-tokens-alpha').querySelector('.truth-current-token')?.textContent).toBe('+1,870');
        expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Generating');
        expect(screen.getByTestId('truth-accuracy-alpha').querySelector('.truth-accuracy-value')?.textContent).toBe('11.5%');
        expect(screen.getByTestId('truth-accuracy-alpha').querySelector('.truth-accuracy-detail')?.textContent).toBe('23 / 200');

        const coding = screen.getByTestId('truth-category-coding');
        const difficultyCounts = Array.from(coding.querySelectorAll('[data-cell-count]')).map((element) =>
            element.getAttribute('data-cell-count')
        );
        expect(difficultyCounts).toEqual(['12', '15', '23']);
        expect(screen.getByText('Easy 12')).toBeTruthy();
        expect(screen.getByText('Medium 15')).toBeTruthy();
        expect(screen.getByText('Hard 23')).toBeTruthy();
        expect(screen.getByTestId('truth-cell-alpha-51').getAttribute('data-difficulty')).toBe('Easy');
        expect(screen.getByTestId('truth-cell-alpha-63').getAttribute('data-difficulty')).toBe('Medium');
        expect(screen.getByTestId('truth-cell-alpha-78').getAttribute('data-difficulty')).toBe('Hard');
        expect(screen.getByTestId('truth-cell-alpha-4').getAttribute('data-state')).toBe('error');
        expect(screen.getByTestId('truth-cell-alpha-26').getAttribute('aria-label')).toBe(
            'Alpha, task 26 (Pairing the vertices of a regular 24-gon), Math: Running'
        );
        expect(screen.getByTestId('truth-cell-alpha-26').getAttribute('title')).toBe(screen.getByTestId('truth-cell-alpha-26').getAttribute('aria-label'));
    });

    it('emits answer selections from pointer and keyboard interaction and exposes run controls', () => {
        const onSelectResult = vi.fn();
        const onStop = vi.fn();
        const onSettings = vi.fn();
        const model = makeModel();
        render(
            <TruthBoard
                tasks={tasks}
                models={[model]}
                subtitle="Qwen 4 / Truth 200"
                currentTask={tasks[25]}
                currentQuestion={26}
                runStatus="running"
                onSelectResult={onSelectResult}
                onStop={onStop}
                onSettings={onSettings}
            />
        );

        const cell = screen.getByTestId('truth-cell-alpha-26');
        fireEvent.click(cell);
        expect(onSelectResult).toHaveBeenLastCalledWith({
            modelId: 'alpha',
            taskId: 26,
            model,
            task: tasks[25],
            state: 'running',
            category: 'Math'
        });
        fireEvent.keyDown(cell, { key: 'Enter' });
        expect(onSelectResult).toHaveBeenCalledTimes(2);
        fireEvent.keyDown(cell, { key: ' ' });
        expect(onSelectResult).toHaveBeenCalledTimes(3);

        fireEvent.click(screen.getByRole('button', { name: 'Stop benchmark' }));
        expect(onStop).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        expect(onSettings).toHaveBeenCalledTimes(1);
    });

    it('supports idle, completed, and empty states without inventing results', () => {
        const onRun = vi.fn();
        const { rerender } = render(
            <TruthBoard tasks={[]} models={[]} runStatus="idle" onRun={onRun} />
        );

        expect(screen.getByRole('heading', { name: 'No active task' })).toBeTruthy();
        expect(screen.getByText('No models selected. Choose a model to compare benchmark results.')).toBeTruthy();
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready');
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 200');
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);
        fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        expect(onRun).toHaveBeenCalledTimes(1);

        const completedModel = makeModel('beta', 'Beta');
        completedModel.currentQuestionStatus = undefined;
        completedModel.currentStatus = undefined;
        completedModel.status = undefined;
        rerender(<TruthBoard tasks={[]} models={[completedModel]} runStatus="complete" />);
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete');
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Complete');
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(200);
        expect(screen.getByTestId('truth-cell-beta-1').getAttribute('data-state')).toBe('correct');
    });

    it('exposes stopped and error run states', () => {
        const { rerender } = render(<TruthBoard runStatus="stopped" />);
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Stopped');
        rerender(<TruthBoard runStatus="error" />);
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Error');
    });

    it('normalizes generated-suite metadata and marks only the active pending cell as running', () => {
        const generatedTasks = tasks.map((task) => ({
            ...task,
            category: task.id <= 50 ? 'math' : task.id <= 100 ? 'coding' : task.id <= 150 ? 'science' : 'instruction',
            sectionLabel:
                task.id <= 50
                    ? 'Math · AIME-style'
                    : task.id <= 100
                      ? 'Coding · Algorithms'
                      : task.id <= 150
                        ? 'Science · Original four-choice'
                        : 'Instruction · IFEval-style'
        }));
        const model = makeModel();
        model.cells = pendingCells();
        model.currentQuestionStatus = undefined;
        model.currentStatus = undefined;
        model.status = undefined;

        render(
            <TruthBoard
                tasks={generatedTasks}
                models={[model]}
                currentTask={generatedTasks[25]}
                currentQuestion={26}
                runStatus="running"
            />
        );

        expect(screen.getByLabelText('Breadcrumb').textContent).toBe('Math / AIME-style / #26');
        expect(screen.getByTestId('truth-cell-alpha-26').getAttribute('data-state')).toBe('running');
        expect(screen.getByTestId('truth-cell-alpha-25').getAttribute('data-state')).toBe('pending');
        expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Generating');
    });

    it('marks streamed token estimates without changing completion-token values', () => {
        const model = makeModel();
        model.tokenEstimate = true;
        model.currentTokenEstimate = true;
        renderBoard({ models: [model] });

        expect(screen.getByTestId('truth-cumulative-alpha').textContent).toBe('~123,456');
        expect(screen.getByTestId('truth-current-tokens-alpha').querySelector('.truth-current-token')?.textContent).toBe('+~1,870');
        expect(screen.getByTestId('truth-cumulative-alpha').getAttribute('title')).toContain('streamed character estimates');
    });

    it('renders every selected model independently and derives pending accuracy from cells', () => {
        const first = makeModel('alpha', 'Alpha');
        const second = makeModel('beta', 'Beta');
        second.correctCount = undefined;
        second.correct = undefined;
        second.accuracy = undefined;
        const secondCells = pendingCells();
        secondCells[0] = 'correct';
        secondCells[1] = 'correct';
        second.cells = secondCells;
        second.currentQuestionStatus = undefined;
        second.currentStatus = undefined;
        second.status = undefined;
        second.currentQuestionTokens = undefined;
        second.currentTokens = undefined;

        render(
            <TruthBoard
                tasks={tasks}
                models={[first, second]}
                currentTask={null}
                runStatus="idle"
            />
        );

        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(400);
        expect(screen.getByTestId('truth-accuracy-beta').querySelector('.truth-accuracy-value')?.textContent).toBe('1%');
        expect(screen.getByTestId('truth-accuracy-beta').querySelector('.truth-accuracy-detail')?.textContent).toBe('2 / 200');
        expect(screen.getByTestId('truth-current-tokens-beta').querySelector('.truth-current-token')?.textContent).toBe('—');
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Ready');
        expect(screen.getByRole('heading', { name: 'No active task' })).toBeTruthy();
    });

    it('retains the latest completed task when a standalone board has no header props', () => {
        const model = makeModel('alpha', 'Alpha');
        model.cells = pendingCells();
        model.currentQuestionStatus = undefined;
        model.currentStatus = undefined;
        model.status = undefined;
        model.lastTaskId = 200;
        model.lastActivity = 1;

        render(<TruthBoard tasks={tasks} models={[model]} runStatus="complete" />);

        expect(screen.getByTestId('truth-current-question').textContent).toBe('200 / 200');
        expect(screen.getByRole('heading', { name: 'Stable task 200' })).toBeTruthy();
        expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Complete');
        expect(document.querySelectorAll('.truth-result-cell--current')).toHaveLength(0);
    });

    it('keeps running cells and current outlines on each model\'s own active task', () => {
        const alpha = makeModel('alpha', 'Alpha');
        const beta = makeModel('beta', 'Beta');
        alpha.cells = pendingCells();
        beta.cells = pendingCells();
        alpha.activeTaskId = 1;
        beta.activeTaskId = 2;
        alpha.currentQuestionStatus = 'Generating task 1';
        beta.currentQuestionStatus = 'Generating task 2';
        alpha.correctCount = undefined;
        beta.correctCount = undefined;

        render(
            <TruthBoard
                tasks={tasks}
                models={[alpha, beta]}
                runStatus="running"
            />
        );

        expect(screen.getByTestId('truth-current-question').textContent).toBe('001 / 200');
        expect(screen.getByRole('heading', { name: 'Stable task 1' })).toBeTruthy();
        expect(screen.getByTestId('truth-cell-alpha-1').getAttribute('data-state')).toBe('running');
        expect(screen.getByTestId('truth-cell-alpha-1').classList.contains('truth-result-cell--current')).toBe(true);
        expect(screen.getByTestId('truth-cell-alpha-2').getAttribute('data-state')).toBe('pending');
        expect(screen.getByTestId('truth-cell-alpha-2').classList.contains('truth-result-cell--current')).toBe(false);
        expect(screen.getByTestId('truth-cell-beta-1').getAttribute('data-state')).toBe('pending');
        expect(screen.getByTestId('truth-cell-beta-2').getAttribute('data-state')).toBe('running');
        expect(screen.getByTestId('truth-cell-beta-2').classList.contains('truth-result-cell--current')).toBe(true);
        expect(screen.getByTestId('truth-cell-beta-1').classList.contains('truth-result-cell--current')).toBe(false);
        expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Generating task 1');
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Generating task 2');
        expect(document.querySelectorAll('.truth-result-cell--current')).toHaveLength(2);
    });
});
