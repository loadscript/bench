// dashboard/truth/TruthDashboard.test.tsx — live provider → grader → board integration.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { BenchGeneration, BenchProvider } from '../../core/types';
import { BenchContextProvider } from '../context';
import { createModelBench } from '../framework/model-kit';
import type { BenchPlugin } from '../framework/types';
import type { TruthMathTask, TruthSuiteMetadata, TruthTask } from '../../truth/types';
import { TRUTH_SUITE } from '../../truth/tasks';
import { withTruthAnswerProtocol } from '../../truth/answer';
import { TruthDashboard } from './TruthDashboard';

const mathTask = (id: string): TruthMathTask => ({
    id,
    sectionLabel: 'Math · AIME-style',
    title: `Integration math ${id}`,
    prompt: `Integration prompt ${id}: return four.`,
    difficulty: 'Easy',
    category: 'math',
    grader: { type: 'math', answer: 4 },
});
const tasks: readonly TruthTask[] = [mathTask('math-1'), mathTask('math-2')];

const plugin = (
    id: string,
    label: string,
    generate: BenchProvider['generate'],
    endpoint = `http://${id}.local/v1`,
): BenchPlugin =>
    createModelBench({
        id,
        label,
        prompt: 'unused legacy prompt',
        baseUrl: endpoint,
        createProvider: () => ({ model: id, generate }),
    });

const correctGeneration = async (
    _prompt: string,
    onUpdate?: (chunk: string) => void,
): Promise<BenchGeneration> => {
    onUpdate?.('\\boxed{4}');
    return {
        content: '\\boxed{4}',
        finishReason: 'stop',
        usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 },
    };
};

const renderDashboard = (
    plugins: BenchPlugin[],
    injectedTasks: readonly TruthTask[] = tasks,
    injectedSuite?: TruthSuiteMetadata,
) =>
    render(
        <BenchContextProvider
            data={{
                selectedPluginIds: plugins.map((entry) => entry.id),
                modelSelectionTouched: true,
                targets: {},
            }}
        >
            <TruthDashboard plugins={plugins} tasks={injectedTasks} suite={injectedSuite} />
        </BenchContextProvider>,
    );

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete (globalThis as { fetch?: unknown }).fetch;
    Reflect.deleteProperty(navigator, 'clipboard');
});

describe('TruthDashboard dynamic integration', () => {
    it('runs every selected model over an injected uneven catalog and inspects string IDs', async () => {
        const writeText = vi.fn(async (_text: string) => {});
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const alphaGenerate = vi.fn(correctGeneration);
        const betaGenerate = vi.fn(correctGeneration);
        renderDashboard([
            plugin('alpha', 'Alpha', alphaGenerate),
            plugin('beta', 'Beta', betaGenerate),
        ]);

        expect(screen.getByTestId('truth-board')).toBeTruthy();
        expect(document.querySelector('.truth-header-subtitle')).toBeNull();
        expect(screen.queryByText(/Discovered plugin suite ·/)).toBeNull();
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(4);
        expect(screen.getByTestId('truth-category-math')).toBeTruthy();
        expect(screen.queryByTestId('truth-category-science')).toBeNull();
        expect(alphaGenerate).not.toHaveBeenCalled();
        expect(betaGenerate).not.toHaveBeenCalled();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'));
        expect(screen.queryByText('Question 2 of 2')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Integration math math-2' })).toBeNull();
        expect(screen.getByRole('heading', { name: 'Model comparison' })).toBeTruthy();
        expect(document.querySelector('.truth-task-header')).toBeNull();

        expect(alphaGenerate).toHaveBeenCalledTimes(2);
        expect(betaGenerate).toHaveBeenCalledTimes(2);
        for (const model of ['alpha', 'beta']) {
            expect(screen.getByTestId(`truth-cell-${model}-math-1`).getAttribute('data-state')).toBe('correct');
            expect(screen.getByTestId(`truth-cell-${model}-math-2`).getAttribute('data-state')).toBe('correct');
            expect(screen.getByTestId(`truth-accuracy-${model}`).textContent).toContain('100%');
            expect(screen.getByTestId(`truth-accuracy-${model}`).textContent).toContain('2 / 2');
            expect(screen.getByTestId(`truth-cumulative-${model}`).textContent).toBe('6');
            expect(screen.getByTestId(`truth-elapsed-${model}`).getAttribute('data-elapsed-kind')).toBe('wall');
            expect(screen.getByTestId(`truth-category-elapsed-math-${model}`).textContent).not.toContain('Recorded elapsed:');
        }
        expect(document.querySelectorAll('.truth-comparison-row')).toHaveLength(2);
        expect(document.querySelectorAll('.truth-result-model-row')).toHaveLength(2);

        fireEvent.click(screen.getByTestId('truth-cell-alpha-math-1'));
        expect(screen.getByRole('dialog', { name: /Integration math math-1/ })).toBeTruthy();
        expect(screen.getByTestId('truth-prompt').textContent).toBe(tasks[0].prompt);
        expect(screen.getByTestId('truth-output').textContent).toBe('\\boxed{4}');
        expect(screen.getByText('The final boxed integer 4 matches.')).toBeTruthy();
        expect(screen.getByText('Completion tokens: 3 (provider usage)')).toBeTruthy();
        expect(screen.getByTestId('truth-result-duration').textContent).toMatch(/^Duration: /);
        expect(screen.getByTestId('truth-result-duration').textContent).not.toBe('Duration: —');

        fireEvent.click(screen.getByRole('button', { name: 'Copy audit JSON' }));
        await waitFor(() => expect(screen.getByTestId('truth-copy-status').textContent).toBe('Copied'));
        expect(writeText).toHaveBeenCalledTimes(1);
        const audit = JSON.parse(writeText.mock.calls[0][0]);
        expect(audit.benchmark).toBe('Agentic Benchmark');
        expect(audit.model).toEqual({ id: 'alpha', label: 'Alpha' });
        expect(audit.question).toEqual({
            ...tasks[0],
            source: { pluginPath: '../questions/math/index.ts' },
        });
        const recordedDuration = audit.result.durationMs;
        expect(recordedDuration).toBe(Number(
            screen.getByTestId('truth-result-duration').getAttribute('data-duration-ms'),
        ));
        expect({ ...audit.result, durationMs: 0 }).toEqual({
            modelId: 'alpha',
            taskId: 'math-1',
            state: 'correct',
            response: '\\boxed{4}',
            gradeDetail: 'The final boxed integer 4 matches.',
            completionTokens: 3,
            promptTokens: 2,
            totalTokens: 5,
            tokenSource: 'provider',
            durationMs: 0,
            finishReason: 'stop',
            transcript: [
                { role: 'user', content: withTruthAnswerProtocol(tasks[0].prompt) },
                { role: 'assistant', content: '\\boxed{4}' },
            ],
            turns: [],
            turnDurationsMs: [],
            toolTrace: [],
            toolCalls: [],
        });
        expect(audit.verification).toEqual({
            state: 'correct',
            gradeDetail: 'The final boxed integer 4 matches.',
            expectedAnswers: 4,
        });

        fireEvent.keyDown(document.body, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByTestId('truth-result-dialog')).toBeNull());

        fireEvent.click(screen.getByTestId('truth-cell-alpha-math-1'));
        fireEvent.mouseDown(screen.getByTestId('truth-result-dialog'));
        await waitFor(() => expect(screen.queryByTestId('truth-result-dialog')).toBeNull());
    });

    it('uses injected suite descriptors for arbitrary category subsets and totals', async () => {
        const customTasks: TruthTask[] = [
            { ...mathTask('math-custom'), title: 'Custom math' },
            { ...mathTask('ts-custom'), category: 'typescript', title: 'Custom TypeScript' },
            { ...mathTask('ts-second'), category: 'typescript', title: 'Second TypeScript' },
        ];
        const customSuite = {
            name: 'Custom plugin subset',
            taskCount: 3,
            tasks: customTasks,
            categories: [
                { id: 'typescript', title: 'TypeScript', section: 'TypeScript section', order: 2 },
                { id: 'math', title: 'Math', section: 'Math section', order: 1 },
                { id: 'science', title: 'Science', section: 'Unrepresented', order: 3 },
            ],
        } as unknown as TruthSuiteMetadata;
        const alphaGenerate = vi.fn(correctGeneration);
        const betaGenerate = vi.fn(correctGeneration);
        renderDashboard(
            [plugin('alpha', 'Alpha', alphaGenerate), plugin('beta', 'Beta', betaGenerate)],
            customTasks,
            customSuite,
        );

        expect(screen.getByTestId('truth-category-math')).toBeTruthy();
        expect(screen.getByTestId('truth-category-typescript')).toBeTruthy();
        expect(screen.queryByTestId('truth-category-science')).toBeNull();
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(6);
        expect(document.querySelectorAll('.truth-result-model-row')).toHaveLength(4);
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 3');

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'));
        expect(alphaGenerate).toHaveBeenCalledTimes(3);
        expect(betaGenerate).toHaveBeenCalledTimes(3);
        expect(screen.getByTestId('truth-accuracy-alpha').textContent).toContain('3 / 3');
        expect(screen.getByTestId('truth-category-elapsed-typescript-alpha')).toBeTruthy();
    });

    it('applies settings, routes edited endpoints, and disables Run for an empty selection', async () => {
        const alphaGenerate = vi.fn(correctGeneration);
        const betaGenerate = vi.fn(correctGeneration);
        const completions: Array<{ url: string; body: Record<string, unknown> }> = [];
        globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
            completions.push({ url: String(input), body: JSON.parse(String(init?.body)) });
            return new Response(
                new ReadableStream({
                    start: (controller) => {
                        controller.enqueue(
                            new TextEncoder().encode(
                                'data: {"choices":[{"delta":{"content":"\\\\boxed{4}"},"finish_reason":"stop"}],"usage":{"completion_tokens":2}}\n\ndata: [DONE]\n\n',
                            ),
                        );
                        controller.close();
                    },
                }),
                { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
            );
        }) as unknown as typeof fetch;

        renderDashboard([
            plugin('alpha', 'Alpha', alphaGenerate),
            plugin('beta', 'Beta', betaGenerate, 'http://beta.local/v1'),
        ]);

        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        expect(screen.getByText(/2 discovered questions across 1 category/)).toBeTruthy();
        expect(screen.queryByText(/Truth 200/)).toBeNull();
        fireEvent.click(screen.getByLabelText('Select Alpha'));
        fireEvent.change(screen.getByLabelText('Endpoint for Beta'), {
            target: { value: 'http://custom.local/v1' },
        });
        fireEvent.change(screen.getByLabelText('Max tokens'), { target: { value: '123' } });
        fireEvent.change(screen.getByLabelText('Temperature'), { target: { value: '0.2' } });
        fireEvent.change(screen.getByLabelText('Top P'), { target: { value: '0.8' } });
        fireEvent.change(screen.getByLabelText('Seed'), { target: { value: '50' } });
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('002 / 2');
        expect(screen.queryByRole('heading', { name: 'Integration math math-2' })).toBeNull();

        expect(alphaGenerate).not.toHaveBeenCalled();
        expect(betaGenerate).not.toHaveBeenCalled();
        expect(completions).toHaveLength(2);
        expect(completions[0].url).toBe('http://custom.local/v1/chat/completions');
        expect(completions[0].body).toEqual(
            expect.objectContaining({
                model: 'beta',
                temperature: 0.2,
                top_p: 0.8,
                max_tokens: 123,
                seed: 50,
                n: 1,
            }),
        );
        expect(completions[1].body).toEqual(expect.objectContaining({ seed: 51 }));
        expect(screen.getByTestId('truth-cell-beta-math-1').getAttribute('data-state')).toBe('correct');
        expect(screen.queryByTestId('truth-cell-alpha-math-1')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        fireEvent.click(screen.getByLabelText('Select Beta'));
        await waitFor(() =>
            expect((screen.getByRole('button', { name: 'Run benchmark' }) as HTMLButtonElement).disabled).toBe(true),
        );
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 2');
        expect(screen.queryByRole('heading', { name: 'No active task' })).toBeNull();
        expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
        expect(screen.queryByText('Agentic Benchmark / —')).toBeNull();
        expect(document.querySelector('.truth-task-header')).toBeNull();
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);
    });

    it('cancels a running view when selection becomes empty and ignores its late completion', async () => {
        let resolveHeld!: (generation: BenchGeneration) => void;
        const held = new Promise<BenchGeneration>((resolve) => {
            resolveHeld = resolve;
        });
        const generate = vi.fn(() => held);
        renderDashboard([plugin('alpha', 'Alpha', generate)]);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => expect(screen.getByTestId('truth-cell-alpha-math-1').getAttribute('data-state')).toBe('running'));

        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        fireEvent.click(screen.getByLabelText('Select Alpha'));
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 2');
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);

        await act(async () => {
            resolveHeld({
                content: '\\boxed{4}',
                finishReason: 'stop',
                usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 },
            });
            await held;
        });
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready');
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 2');
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);
    });

    it('keeps only the demo fleet descriptor without discovered catalog counts', () => {
        const demoPlugin = {
            ...plugin('demo', 'Demo', correctGeneration),
            demo: true,
        };
        renderDashboard([demoPlugin]);

        expect(document.querySelector('.truth-header-subtitle')?.textContent).toBe(
            'DEMO FLEET · synthetic offline providers',
        );
        expect(screen.queryByText(/Discovered plugin suite ·/)).toBeNull();
    });

    it('keeps a finished model complete while another model is still running', async () => {
        let resolveBeta!: (generation: BenchGeneration) => void;
        const betaHeld = new Promise<BenchGeneration>((resolve) => {
            resolveBeta = resolve;
        });
        const completed: BenchGeneration = {
            content: '\\boxed{4}',
            finishReason: 'stop',
            usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 },
        };
        const alphaGenerate = vi.fn(correctGeneration);
        const betaGenerate = vi.fn((prompt: string, onUpdate?: (chunk: string) => void) =>
            prompt.includes('Integration prompt math-1:') ? betaHeld : correctGeneration(prompt, onUpdate),
        );
        renderDashboard([
            plugin('alpha', 'Alpha', alphaGenerate),
            plugin('beta', 'Beta', betaGenerate),
        ]);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Complete'));
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Running');
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Generating question 1');
        expect(screen.getByTestId('truth-elapsed-alpha').getAttribute('data-elapsed-kind')).toBe('wall');
        expect(screen.getByTestId('truth-elapsed-beta').getAttribute('data-elapsed-kind')).toBe('recorded');

        await act(async () => {
            resolveBeta(completed);
            await betaHeld;
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'));
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Complete');
    });

    it('uses per-model activity for the matrix and earliest-active header policy', async () => {
        let resolveAlpha!: (generation: BenchGeneration) => void;
        let resolveBeta!: (generation: BenchGeneration) => void;
        const alphaHeld = new Promise<BenchGeneration>((resolve) => {
            resolveAlpha = resolve;
        });
        const betaHeld = new Promise<BenchGeneration>((resolve) => {
            resolveBeta = resolve;
        });
        const completed: BenchGeneration = {
            content: '\\boxed{4}',
            finishReason: 'stop',
            usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 },
        };
        const alphaGenerate = vi.fn((prompt: string, onUpdate?: (chunk: string) => void) =>
            prompt.includes('Integration prompt math-1:') ? alphaHeld : correctGeneration(prompt, onUpdate),
        );
        const betaGenerate = vi.fn((prompt: string, onUpdate?: (chunk: string) => void) =>
            prompt.includes('Integration prompt math-2:') ? betaHeld : correctGeneration(prompt, onUpdate),
        );
        renderDashboard([
            plugin('alpha', 'Alpha', alphaGenerate),
            plugin('beta', 'Beta', betaGenerate),
        ]);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => {
            expect(screen.getByTestId('truth-cell-alpha-math-1').getAttribute('data-state')).toBe('running');
            expect(screen.getByTestId('truth-cell-beta-math-2').getAttribute('data-state')).toBe('running');
        });

        expect(screen.getByTestId('truth-current-question').textContent).toBe('001 / 2');
        expect(screen.queryByRole('heading', { name: 'Integration math math-1' })).toBeNull();
        expect(screen.getByTestId('truth-cell-alpha-math-1').classList.contains('truth-result-cell--current')).toBe(true);
        expect(screen.getByTestId('truth-cell-alpha-math-2').getAttribute('data-state')).toBe('pending');
        expect(screen.getByTestId('truth-cell-beta-math-1').getAttribute('data-state')).toBe('correct');
        expect(screen.getByTestId('truth-cell-beta-math-2').classList.contains('truth-result-cell--current')).toBe(true);
        expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Generating question 1');
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Generating question 2');

        await act(async () => {
            resolveBeta(completed);
            await betaHeld;
        });
        await waitFor(() => expect(screen.getByTestId('truth-cell-beta-math-2').getAttribute('data-state')).toBe('correct'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('001 / 2');
        await act(async () => {
            resolveAlpha(completed);
            await alphaHeld;
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('002 / 2');
        expect(screen.queryByRole('heading', { name: 'Integration math math-2' })).toBeNull();
        expect(screen.getByTestId('truth-cell-alpha-math-1').getAttribute('data-state')).toBe('correct');
        expect(screen.getByTestId('truth-cell-alpha-math-2').getAttribute('data-state')).toBe('correct');
        expect(screen.getByTestId('truth-cell-beta-math-2').getAttribute('data-state')).toBe('correct');
    });

    it('shows the resolved default suite name and provenance in settings', () => {
        renderDashboard([plugin('alpha', 'Alpha', vi.fn(correctGeneration))]);
        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        expect(screen.getByText(`${TRUTH_SUITE.name} — 2 discovered questions across 1 category.`)).toBeTruthy();
        expect(screen.getByText(TRUTH_SUITE.provenance)).toBeTruthy();
    });

    it('disables Run and does not auto-run for an empty injected suite', async () => {
        const generate = vi.fn(correctGeneration);
        renderDashboard([plugin('alpha', 'Alpha', generate)], []);

        const run = screen.getByRole('button', { name: 'Run benchmark' }) as HTMLButtonElement;
        expect(run.disabled).toBe(true);
        expect(screen.getByRole('heading', { name: 'No questions discovered' })).toBeTruthy();
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 0');
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);
        await act(async () => {
            fireEvent.click(run);
        });
        expect(generate).not.toHaveBeenCalled();
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready');
    });
});
