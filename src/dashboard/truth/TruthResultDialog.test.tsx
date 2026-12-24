// dashboard/truth/TruthResultDialog.test.tsx — optional transcript/tool rendering.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { TruthMathTask, TruthTask } from '../../truth/types';
import type { TruthTaskResult } from '../../truth/runner';
import { TRUTH_SUITE } from '../../truth/tasks';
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
    Reflect.deleteProperty(navigator, 'clipboard');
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

        expect(screen.queryByText('Easy difficulty')).toBeNull();
        expect(screen.queryByText('Math · AIME-style / math')).toBeNull();
        expect(screen.queryByText(/AIME-style/)).toBeNull();
        expect(screen.getByText('Alpha')).toBeTruthy();
        expect(screen.getByText('Correct')).toBeTruthy();
        expect(screen.getByTestId('truth-prompt').textContent).toBe(task.prompt);
        expect(screen.getByTestId('truth-output').textContent).toBe('Final answer');
        expect(screen.queryByLabelText('Transcript')).toBeNull();
        expect(screen.queryByLabelText('Tool events')).toBeNull();
        expect(screen.getByTestId('truth-result-duration').textContent).toBe('Duration: 125 ms');
    });

    it('copies the complete one-shot audit from underlying task and result objects', async () => {
        const writeText = vi.fn(async (_text: string) => {});
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const result: TruthTaskResult = {
            ...baseResult(),
            promptTokens: 2,
            totalTokens: 5,
        };
        render(
            <TruthResultDialog
                task={task}
                modelId="alpha"
                modelLabel="Alpha"
                suite={TRUTH_SUITE}
                state="correct"
                result={result}
                onClose={vi.fn()}
            />,
        );

        const button = screen.getByRole('button', { name: 'Copy audit JSON' }) as HTMLButtonElement;
        expect(button.type).toBe('button');
        button.focus();
        expect(document.activeElement).toBe(button);
        fireEvent.click(button);
        await waitFor(() => expect(screen.getByTestId('truth-copy-status').textContent).toBe('Copied'));

        expect(writeText).toHaveBeenCalledTimes(1);
        const audit = JSON.parse(writeText.mock.calls[0][0]);
        expect(audit.schemaVersion).toBe('1.0');
        expect(audit.benchmark).toBe('Agentic Benchmark');
        expect(audit.suite.name).toBe('Agentic Benchmark');
        expect(audit.suite.taskCount).toBe(410);
        expect(audit.model).toEqual({ id: 'alpha', label: 'Alpha' });
        expect(audit.question).toEqual({
            ...task,
            source: { pluginPath: '../questions/math/index.ts' },
        });
        expect(audit.result).toEqual(result);
        expect(audit.verification).toEqual({
            state: 'correct',
            gradeDetail: 'Graded exactly.',
            expectedAnswers: 4,
        });
    });

    it('copies every multi-turn transcript entry, tool call, duration, and expected answer', async () => {
        const writeText = vi.fn(async (_text: string) => {});
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const simulate = (args: unknown): unknown => {
            const value = args as { a: number; b: number };
            return { total: value.a + value.b };
        };
        const toolTask: TruthTask = {
            ...task,
            id: 'tool-audit-multi-turn',
            sectionLabel: 'Tool Usage · Simulated tools',
            title: 'Tool audit question',
            prompt: 'Add two and three, then confirm.',
            category: 'tool-usage',
            turns: [{ content: 'Confirm the total.' }],
            tools: [{ name: 'add', simulate }],
            grader: { type: 'exact', answer: 'done' },
        };
        const toolCall = {
            turn: 1,
            name: 'add',
            arguments: { a: 2, b: 3 },
            result: { total: 5 },
            status: 'simulated' as const,
        };
        const call = '{"tool":"add","arguments":{"a":2,"b":3}}';
        const toolResult = '{"tool":"add","result":{"total":5}}';
        const result: TruthTaskResult = {
            ...baseResult(),
            modelId: 'beta',
            taskId: toolTask.id,
            response: 'done',
            gradeDetail: 'Verified the simulated call and final answer.',
            completionTokens: 7,
            promptTokens: 10,
            totalTokens: 17,
            transcript: [
                { role: 'user', content: toolTask.prompt },
                { role: 'assistant', content: call },
                { role: 'user', content: toolResult },
                { role: 'assistant', content: 'intermediate' },
                { role: 'user', content: 'Confirm the total.' },
                { role: 'assistant', content: 'done' },
            ],
            turns: [
                {
                    turn: 1,
                    durationMs: 40,
                    response: call,
                    completionTokens: 2,
                    promptTokens: 4,
                    toolName: 'add',
                },
                {
                    turn: 2,
                    durationMs: 85,
                    response: 'done',
                    completionTokens: 5,
                    promptTokens: 6,
                },
            ],
            turnDurationsMs: [40, 85],
            toolTrace: [toolCall],
            toolCalls: [toolCall],
        };
        render(
            <TruthResultDialog
                task={toolTask}
                modelId="beta"
                modelLabel="Beta"
                suite={TRUTH_SUITE}
                state="correct"
                result={result}
                onClose={vi.fn()}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Copy audit JSON' }));
        await waitFor(() => expect(screen.getByTestId('truth-copy-status').textContent).toBe('Copied'));
        const audit = JSON.parse(writeText.mock.calls[0][0]);

        expect(audit.question.source).toEqual({ pluginPath: '../questions/tool-usage/index.ts' });
        expect(audit.question.turns).toEqual(toolTask.turns);
        expect(audit.question.tools).toEqual([{
            name: 'add',
            simulate: Function.prototype.toString.call(simulate),
        }]);
        expect(audit.result).toEqual(result);
        expect(audit.result.transcript).toHaveLength(6);
        expect(audit.result.toolTrace).toEqual([toolCall]);
        expect(audit.result.toolCalls).toEqual([toolCall]);
        expect(audit.result.turnDurationsMs).toEqual([40, 85]);
        expect(audit.verification).toEqual({
            state: 'correct',
            gradeDetail: 'Verified the simulated call and final answer.',
            expectedAnswers: 'done',
        });
    });

    it('keeps the dialog open with Copy failed when the Clipboard API rejects', async () => {
        const writeText = vi.fn(async (_text: string) => {
            throw new Error('clipboard denied');
        });
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const onClose = vi.fn();
        render(
            <TruthResultDialog
                task={task}
                modelLabel="Alpha"
                state="correct"
                result={baseResult()}
                onClose={onClose}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Copy audit JSON' }));
        await waitFor(() => expect(screen.getByTestId('truth-copy-status').textContent).toBe('Copy failed'));
        expect(screen.getByTestId('truth-result-dialog')).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.keyDown(document.body, { key: 'Escape' });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        // The isolated parent mock does not unmount the dialog; Escape still
        // follows the existing close callback contract.
        expect(screen.getByTestId('truth-result-dialog')).toBeTruthy();
    });
});
