// src/App.truth.test.tsx — real dev-shell Truth suite smoke coverage.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';
import { TRUTH_TASKS } from './truth/tasks';

const completionBodies: Array<Record<string, unknown>> = [];

const installProvider = (
    catalog: () => Array<{ id: string }> = () => [{ id: 'mock-alpha' }]
) => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/models')) {
            return new Response(
                JSON.stringify({ object: 'list', data: catalog() }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
        }
        if (url.endsWith('/chat/completions')) {
            const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
            completionBodies.push(body);
            return new Response(
                new ReadableStream({
                    start: (controller) => {
                        controller.enqueue(
                            new TextEncoder().encode(
                                'data: {"choices":[{"delta":{},"finish_reason":"length"}],"usage":{"prompt_tokens":2,"completion_tokens":1,"total_tokens":3}}\n\ndata: [DONE]\n\n'
                            )
                        );
                        controller.close();
                    }
                }),
                { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
            );
        }
        throw new Error(`unexpected fetch: ${url}`);
    }) as unknown as typeof fetch;
};

afterEach(() => {
    cleanup();
    completionBodies.length = 0;
    vi.restoreAllMocks();
    delete (globalThis as { fetch?: unknown }).fetch;
});

describe('App Truth integration', () => {
    it('mounts the discovered board and executes every local task without auto-run', async () => {
        installProvider();
        render(<App />);

        fireEvent.change(screen.getByTestId('provider-url-input'), {
            target: { value: 'http://mock.local/v1' }
        });
        await act(async () => {
            fireEvent.click(screen.getByTestId('load-models'));
        });
        // The expanded discovered board needs scoped mount and run headroom;
        // both nested waits remain below this test's outer budget.
        await waitFor(() => expect(screen.getByTestId('truth-board')).toBeTruthy(), {
            timeout: 10000
        });
        expect(screen.queryByText('Model Benchmark')).toBeNull();
        expect(screen.getByRole('heading', { name: 'Agentic Benchmark', level: 1 })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Truth Benchmark' })).toBeNull();
        expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
        expect(document.querySelector('.truth-progress-summary')).toBeNull();
        expect(completionBodies).toHaveLength(0);

        const run = screen.getByRole('button', { name: 'Run benchmark' }) as HTMLButtonElement;
        await waitFor(() => expect(run.disabled).toBe(false), {
            timeout: 10000
        });
        expect(completionBodies).toHaveLength(0);

        await act(async () => {
            fireEvent.click(run);
        });
        await waitFor(() => expect(screen.getByTestId('truth-run-status').textContent).toBe('Complete'), {
            timeout: 60000
        });

        expect(completionBodies).toHaveLength(TRUTH_TASKS.length);
        expect(completionBodies[0]).toEqual(
            expect.objectContaining({
                model: 'mock-alpha',
                temperature: 1,
                top_p: 0.95,
                max_tokens: 32768,
                seed: 1000,
                n: 1,
                stream: true,
                stream_options: { include_usage: true }
            })
        );
        expect(completionBodies[TRUTH_TASKS.length - 1]).toEqual(
            expect.objectContaining({ seed: 1000 + TRUTH_TASKS.length - 1 })
        );
        const cells = document.querySelectorAll('[data-truth-cell="true"]');
        expect(cells).toHaveLength(TRUTH_TASKS.length);
        expect(Array.from(cells).map((cell) => cell.getAttribute('data-state'))).toEqual(
            Array.from({ length: TRUTH_TASKS.length }, () => 'limit')
        );
        expect(screen.getByTestId('truth-accuracy-mock-alpha').textContent).toContain('0%');
        expect(screen.getByTestId('truth-accuracy-mock-alpha').textContent).toContain(`0 / ${TRUTH_TASKS.length}`);
        expect(screen.getByTestId('truth-cumulative-mock-alpha').textContent).toBe(String(TRUTH_TASKS.length));
    }, 90000);

    it('keeps the provider URL and Load Models flow available from settings', async () => {
        let catalog = [{ id: 'first-model' }];
        installProvider(() => catalog);
        render(<App />);
        fireEvent.change(screen.getByTestId('provider-url-input'), {
            target: { value: 'http://first.local/v1' }
        });
        await act(async () => {
            fireEvent.click(screen.getByTestId('load-models'));
        });
        await waitFor(() => expect(screen.getByTestId('truth-board')).toBeTruthy(), {
            timeout: 10000
        });

        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        expect(screen.getByLabelText('Provider base URL')).toHaveProperty('value', 'http://first.local/v1');
        fireEvent.change(screen.getByLabelText('Provider base URL'), {
            target: { value: 'http://second.local/v1' }
        });
        catalog = [{ id: 'second-model' }];
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Load Models' }));
        });

        await waitFor(() => expect(screen.queryByTestId('truth-settings-dialog')).toBeNull());
        expect(completionBodies).toHaveLength(0);
        fireEvent.click(screen.getByRole('button', { name: 'Benchmark settings' }));
        expect(screen.getByLabelText('Select second-model')).toBeTruthy();
        expect(screen.getByLabelText('Provider base URL')).toHaveProperty('value', 'http://second.local/v1');
    }, 20000);
});
