// dashboard/truth/TruthDashboard.test.tsx — live provider → grader → board integration.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { BenchGeneration, BenchProvider } from '../../core/types';
import { BenchContextProvider } from '../context';
import { createModelBench } from '../framework/model-kit';
import type { BenchPlugin } from '../framework/types';
import type { TruthMathTask } from '../../truth/types';
import { TruthDashboard } from './TruthDashboard';

const mathTask = (id: number): TruthMathTask => ({
    id,
    sectionLabel: 'Math · AIME-style',
    title: `Integration math ${id}`,
    prompt: `Integration prompt ${id}: return four.`,
    difficulty: 'Easy',
    category: 'math',
    grader: { type: 'math', answer: 4 }
});
const tasks = [mathTask(1), mathTask(2)];

const plugin = (
    id: string,
    label: string,
    generate: BenchProvider['generate'],
    endpoint = `http://${id}.local/v1`
): BenchPlugin =>
    createModelBench({
        id,
        label,
        prompt: 'unused legacy prompt',
        baseUrl: endpoint,
        createProvider: () => ({ model: id, generate })
    });

const correctGeneration = async (
    _prompt: string,
    onUpdate?: (chunk: string) => void
): Promise<BenchGeneration> => {
    onUpdate?.('\\boxed{4}');
    return {
        content: '\\boxed{4}',
        finishReason: 'stop',
        usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 }
    };
};

const renderDashboard = (plugins: BenchPlugin[]) =>
    render(
        <BenchContextProvider
            data={{
                selectedPluginIds: plugins.map((entry) => entry.id),
                modelSelectionTouched: true,
                targets: {}
            }}
        >
            <TruthDashboard plugins={plugins} tasks={tasks} />
        </BenchContextProvider>
    );

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete (globalThis as { fetch?: unknown }).fetch;
});

describe('TruthDashboard integration', () => {
    it('grades every selected model response into the fixed 200-cell matrix and inspects it', async () => {
        const alphaGenerate = vi.fn(correctGeneration);
        const betaGenerate = vi.fn(correctGeneration);
        renderDashboard([
            plugin('alpha', 'Alpha', alphaGenerate),
            plugin('beta', 'Beta', betaGenerate)
        ]);

        expect(screen.getByTestId('truth-board')).toBeTruthy();
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(400);
        expect(screen.getByRole('button', { name: 'Run benchmark' })).toBeTruthy();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'));

        expect(alphaGenerate).toHaveBeenCalledTimes(2);
        expect(betaGenerate).toHaveBeenCalledTimes(2);
        for (const model of ['alpha', 'beta']) {
            expect(screen.getByTestId(`truth-cell-${model}-1`).getAttribute('data-state')).toBe('correct');
            expect(screen.getByTestId(`truth-cell-${model}-2`).getAttribute('data-state')).toBe('correct');
            expect(screen.getByTestId(`truth-cell-${model}-3`).getAttribute('data-state')).toBe('pending');
            expect(screen.getByTestId(`truth-accuracy-${model}`).textContent).toContain('1%');
            expect(screen.getByTestId(`truth-accuracy-${model}`).textContent).toContain('2 / 200');
            expect(screen.getByTestId(`truth-cumulative-${model}`).textContent).toBe('6');
        }

        fireEvent.click(screen.getByTestId('truth-cell-alpha-1'));
        expect(screen.getByRole('dialog', { name: /Integration math 1/ })).toBeTruthy();
        expect(screen.getByText(tasks[0].prompt)).toBeTruthy();
        expect(screen.getByText('\\boxed{4}')).toBeTruthy();
        expect(screen.getByText('The final boxed integer 4 matches.')).toBeTruthy();
        expect(screen.getByText('Completion tokens: 3 (provider usage)')).toBeTruthy();

        fireEvent.keyDown(document.body, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByTestId('truth-result-dialog')).toBeNull());

        fireEvent.click(screen.getByTestId('truth-cell-alpha-1'));
        fireEvent.mouseDown(screen.getByTestId('truth-result-dialog'));
        await waitFor(() => expect(screen.queryByTestId('truth-result-dialog')).toBeNull());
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
                                'data: {"choices":[{"delta":{"content":"\\\\boxed{4}"},"finish_reason":"stop"}],"usage":{"completion_tokens":2}}\n\ndata: [DONE]\n\n'
                            )
                        );
                        controller.close();
                    }
                }),
                { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
            );
        }) as unknown as typeof fetch;

        renderDashboard([
            plugin('alpha', 'Alpha', alphaGenerate),
            plugin('beta', 'Beta', betaGenerate, 'http://beta.local/v1')
        ]);

        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        fireEvent.click(screen.getByLabelText('Select Alpha'));
        fireEvent.change(screen.getByLabelText('Endpoint for Beta'), {
            target: { value: 'http://custom.local/v1' }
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
        expect(screen.getByTestId('truth-current-question').textContent).toBe('002 / 200');
        expect(screen.getByRole('heading', { name: 'Integration math 2' })).toBeTruthy();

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
                n: 1
            })
        );
        expect(completions[1].body).toEqual(expect.objectContaining({ seed: 51 }));
        expect(screen.getByTestId('truth-cell-beta-1').getAttribute('data-state')).toBe('correct');
        expect(screen.queryByTestId('truth-cell-alpha-1')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        fireEvent.click(screen.getByLabelText('Select Beta'));
        await waitFor(() =>
            expect((screen.getByRole('button', { name: 'Run benchmark' }) as HTMLButtonElement).disabled).toBe(true)
        );
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 200');
        expect(screen.getByRole('heading', { name: 'No active task' })).toBeTruthy();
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
        await waitFor(() => expect(screen.getByTestId('truth-cell-alpha-1').getAttribute('data-state')).toBe('running'));

        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        fireEvent.click(screen.getByLabelText('Select Alpha'));
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 200');
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);

        await act(async () => {
            resolveHeld({
                content: '\\boxed{4}',
                finishReason: 'stop',
                usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 }
            });
            await held;
        });
        expect(screen.getByTestId('truth-run-status').textContent).toBe('Ready');
        expect(screen.getByTestId('truth-current-question').textContent).toBe('000 / 200');
        expect(document.querySelectorAll('[data-truth-cell="true"]')).toHaveLength(0);
    });

    it('labels an explicitly demo provider fleet in the Truth subtitle', () => {
        const demoPlugin = {
            ...plugin('demo', 'Demo', correctGeneration),
            demo: true
        };
        renderDashboard([demoPlugin]);

        expect(document.querySelector('.truth-header-subtitle')?.textContent).toBe(
            'DEMO FLEET · synthetic offline providers · Original generated 200-task suite · Quick = 1 attempt · not official Truth 200 · not score-comparable to Reddit'
        );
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
            usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 }
        };
        const alphaGenerate = vi.fn((prompt: string, onUpdate?: (chunk: string) => void) =>
            prompt.includes('Integration prompt 1:') ? alphaHeld : correctGeneration(prompt, onUpdate)
        );
        const betaGenerate = vi.fn((prompt: string, onUpdate?: (chunk: string) => void) =>
            prompt.includes('Integration prompt 2:') ? betaHeld : correctGeneration(prompt, onUpdate)
        );
        renderDashboard([
            plugin('alpha', 'Alpha', alphaGenerate),
            plugin('beta', 'Beta', betaGenerate)
        ]);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
        });
        await waitFor(() => {
            expect(screen.getByTestId('truth-cell-alpha-1').getAttribute('data-state')).toBe('running');
            expect(screen.getByTestId('truth-cell-beta-2').getAttribute('data-state')).toBe('running');
        });

        // Alpha is still on task 1 while Beta has already finished task 1 and
        // is held on task 2. The header chooses the earliest active position.
        expect(screen.getByTestId('truth-current-question').textContent).toBe('001 / 200');
        expect(screen.getByRole('heading', { name: 'Integration math 1' })).toBeTruthy();
        expect(screen.getByTestId('truth-cell-alpha-1').classList.contains('truth-result-cell--current')).toBe(true);
        expect(screen.getByTestId('truth-cell-alpha-2').getAttribute('data-state')).toBe('pending');
        expect(screen.getByTestId('truth-cell-beta-1').getAttribute('data-state')).toBe('correct');
        expect(screen.getByTestId('truth-cell-beta-2').classList.contains('truth-result-cell--current')).toBe(true);
        expect(screen.getByTestId('truth-status-alpha').textContent).toBe('Generating task 1');
        expect(screen.getByTestId('truth-status-beta').textContent).toBe('Generating task 2');

        // Complete Beta first, then Alpha. Alpha's queued task 2 then settles;
        // the settled header retains that latest position instead of resetting.
        await act(async () => {
            resolveBeta(completed);
            await betaHeld;
        });
        await waitFor(() => expect(screen.getByTestId('truth-cell-beta-2').getAttribute('data-state')).toBe('correct'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('001 / 200');
        await act(async () => {
            resolveAlpha(completed);
            await alphaHeld;
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'));
        expect(screen.getByTestId('truth-current-question').textContent).toBe('002 / 200');
        expect(screen.getByRole('heading', { name: 'Integration math 2' })).toBeTruthy();
        expect(screen.getByTestId('truth-cell-alpha-1').getAttribute('data-state')).toBe('correct');
        expect(screen.getByTestId('truth-cell-alpha-2').getAttribute('data-state')).toBe('correct');
        expect(screen.getByTestId('truth-cell-beta-2').getAttribute('data-state')).toBe('correct');
    });
});
