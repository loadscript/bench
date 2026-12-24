// dashboard/truth/TruthResultDialog.test.tsx — optional transcript/tool rendering.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { TruthMathTask } from '../../truth/types';
import type { TruthTaskResult } from '../../truth/runner';
import { TruthResultDialog } from './TruthResultDialog';

const task: TruthMathTask = {
    id: 'math-transcript',
    sectionLabel: 'Math · AIME-style',
    title: 'Transcript question',
    prompt: 'Use the calculator and then answer.',
    difficulty: 'Easy',
    category: 'math',
    grader: { type: 'math', answer: 4 },
};

const baseResult = (): TruthTaskResult => ({
    modelId: 'alpha',
    taskId: 'math-transcript',
    state: 'correct',
    response: 'Final answer',
    gradeDetail: 'Graded exactly.',
    completionTokens: 3,
    tokenSource: 'provider',
    durationMs: 125,
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('TruthResultDialog conversation artifacts', () => {
    it('renders transcript turns and simulated tool events as safe readable text', () => {
        const toolCalls = [
            {
                turn: 1,
                name: 'calculator',
                arguments: { expression: '2+2' },
                result: 'tool-result-42',
                status: 'simulated' as const,
            },
        ];
        const result: TruthTaskResult = {
            ...baseResult(),
            transcript: [
                { role: 'user', content: 'Calculate two plus two.' },
                { role: 'assistant', content: '{"tool":"calculator","arguments":{"expression":"2+2"}}' },
                { role: 'tool', name: 'calculator', content: 'tool-result-42' },
                { role: 'assistant', content: '<img src=x onerror=alert(1)> Final answer' },
            ],
            toolCalls,
            toolTrace: toolCalls,
            turnDurationsMs: [40, 85],
        };
        const { container } = render(
            <TruthResultDialog
                task={task}
                modelLabel="Alpha"
                state="correct"
                result={result}
                onClose={vi.fn()}
            />,
        );

        expect(screen.getByLabelText('Transcript')).toBeTruthy();
        expect(screen.getByText('User')).toBeTruthy();
        expect(screen.getAllByText('Assistant')).toHaveLength(2);
        expect(screen.getByText('calculator')).toBeTruthy();
        expect(screen.getByText('Calculate two plus two.')).toBeTruthy();
        expect(screen.getByText('tool-result-42')).toBeTruthy();
        expect(screen.getByLabelText('Tool events')).toBeTruthy();
        expect(screen.getByText('Status: simulated')).toBeTruthy();
        expect(screen.getByText('Input: {"expression":"2+2"}')).toBeTruthy();
        expect(screen.getByText('Turn 1: 40 ms')).toBeTruthy();
        expect(screen.getByText('Turn 2: 85 ms')).toBeTruthy();
        expect(screen.getByTestId('truth-result-duration').textContent).toBe('Duration: 125 ms');
        expect(screen.getByText('<img src=x onerror=alert(1)> Final answer')).toBeTruthy();
        expect(container.querySelector('img')).toBeNull();
    });

    it('keeps one-shot output and duration without inventing transcript sections', () => {
        render(
            <TruthResultDialog
                task={task}
                modelLabel="Alpha"
                state="correct"
                result={baseResult()}
                onClose={vi.fn()}
            />,
        );

        expect(screen.getByTestId('truth-prompt').textContent).toBe(task.prompt);
        expect(screen.getByTestId('truth-output').textContent).toBe('Final answer');
        expect(screen.queryByLabelText('Transcript')).toBeNull();
        expect(screen.queryByLabelText('Tool events')).toBeNull();
        expect(screen.getByTestId('truth-result-duration').textContent).toBe('Duration: 125 ms');
    });
});
