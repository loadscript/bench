import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    createLocalTruthCodeRuntime,
    executeCodeSuite,
    extractLastCodeBlock,
} from './code-runtime';
import { executeWithWorker } from './worker-runtime';
import type { TruthCodeTest } from './types';

const addTests: readonly TruthCodeTest[] = [
    { name: 'positive', args: [2, 3], expected: 5 },
    { name: 'negative', args: [-4, 10], expected: 6 },
    { name: 'zero', args: [0, 0], expected: 0 },
];

afterEach(() => vi.unstubAllGlobals());

describe('JavaScript code execution', () => {
    it('returns exact results for passing and failing functional tests', async () => {
        const runtime = createLocalTruthCodeRuntime();
        const passing = await runtime.execute('function add(a, b) { return a + b; }', 'add', addTests, 1000);
        expect(passing).toEqual({
            functionFound: true,
            results: [
                { name: 'positive', passed: true, actual: 5 },
                { name: 'negative', passed: true, actual: 6 },
                { name: 'zero', passed: true, actual: 0 },
            ],
        });

        const failing = await runtime.execute('function add(a, b) { return a - b; }', 'add', addTests, 1000);
        expect(failing).toEqual({
            functionFound: true,
            results: [
                { name: 'positive', passed: false, actual: -1, error: 'Expected 5.' },
                { name: 'negative', passed: false, actual: -14, error: 'Expected 6.' },
                { name: 'zero', passed: true, actual: 0 },
            ],
        });
    });

    it('supports async functions and reports exceptions without a fabricated pass', async () => {
        const asyncResult = await executeCodeSuite(
            'async function add(a, b) { await Promise.resolve(); return a + b; }',
            'add',
            addTests,
            1000,
        );
        expect(asyncResult.results.map((result) => ({ name: result.name, passed: result.passed, actual: result.actual }))).toEqual([
            { name: 'positive', passed: true, actual: 5 },
            { name: 'negative', passed: true, actual: 6 },
            { name: 'zero', passed: true, actual: 0 },
        ]);

        const throwing = await executeCodeSuite(
            'function add() { throw new Error("boom"); }',
            'add',
            [{ name: 'exception', args: [], expected: 0 }],
            1000,
        );
        expect(throwing).toEqual({
            functionFound: true,
            results: [{ name: 'exception', passed: false, error: 'boom' }],
        });
    });

    it('accepts ES export declarations and CommonJS named exports', async () => {
        const esResult = await executeCodeSuite(
            'export function add(a, b) { return a + b; }',
            'add',
            addTests,
            1000,
        );
        expect(esResult.results.map((result) => ({ name: result.name, passed: result.passed }))).toEqual([
            { name: 'positive', passed: true },
            { name: 'negative', passed: true },
            { name: 'zero', passed: true },
        ]);
        const commonJsResult = await executeCodeSuite(
            'module.exports = { add: (a, b) => a + b };',
            'add',
            addTests,
            1000,
        );
        expect(commonJsResult.results.map((result) => ({ name: result.name, passed: result.passed }))).toEqual([
            { name: 'positive', passed: true },
            { name: 'negative', passed: true },
            { name: 'zero', passed: true },
        ]);
    });

    it('clones mutable arguments between evaluations', async () => {
        const runtime = createLocalTruthCodeRuntime();
        const tests: readonly TruthCodeTest[] = [
            { name: 'mutate', args: [[1, 2]], expected: [1, 2, 3] },
        ];
        const source = 'function mutate(values) { values.push(3); return values; }';
        const first = await runtime.execute(source, 'mutate', tests, 1000);
        const second = await runtime.execute(source, 'mutate', tests, 1000);
        expect(first).toEqual({
            functionFound: true,
            results: [{ name: 'mutate', passed: true, actual: [1, 2, 3] }],
        });
        expect(second).toEqual(first);
        expect(tests[0]).toEqual({ name: 'mutate', args: [[1, 2]], expected: [1, 2, 3] });
    });

    it('disables obvious network capabilities in the execution scope', async () => {
        const result = await executeCodeSuite(
            "function add(a, b) { return fetch('https://example.com'); }",
            'add',
            [{ name: 'network', args: [1, 2], expected: 3 }],
            1000,
        );
        expect(result).toEqual({
            functionFound: true,
            results: [{ name: 'network', passed: false, error: 'Network access is disabled during code evaluation.' }],
        });
    });

    it('blocks network access through globalThis as well', async () => {
        const result = await executeCodeSuite(
            "function add(a, b) { return globalThis.fetch('https://example.com'); }",
            'add',
            [{ name: 'global network', args: [1, 2], expected: 3 }],
            1000,
        );
        expect(result).toEqual({
            functionFound: true,
            results: [{ name: 'global network', passed: false, error: 'Network access is disabled during code evaluation.' }],
        });
    });

    it('times out a never-settling async test', async () => {
        const result = await executeCodeSuite(
            'function add() { return new Promise(() => {}); }',
            'add',
            [{ name: 'never', args: [], expected: 0 }],
            20,
        );
        expect(result.functionFound).toBe(true);
        expect(result.results).toEqual([{ name: 'never', passed: false, error: 'Test “never” timed out.' }]);
        expect(result.error).toBe('Code execution timed out.');
    });
});

describe('worker runtime lifecycle', () => {
    it('terminates a worker after a completed evaluation', async () => {
        const workers: FakeWorker[] = [];
        class FakeWorker {
            onmessage: ((event: MessageEvent) => void) | null = null;
            onerror: ((event: ErrorEvent) => void) | null = null;
            terminated = false;
            constructor() { workers.push(this); }
            postMessage(request: { id: number; source: string; functionName: string; tests: readonly TruthCodeTest[]; timeoutMs?: number }): void {
                void executeCodeSuite(request.source, request.functionName, request.tests, request.timeoutMs).then((result) => {
                    this.onmessage?.({ data: { id: request.id, result } } as MessageEvent);
                });
            }
            terminate(): void { this.terminated = true; }
        }
        vi.stubGlobal('Worker', FakeWorker);
        const result = await executeWithWorker('function add(a, b) { return a + b; }', 'add', addTests, 1000);
        expect(result.functionFound).toBe(true);
        expect(result.results.map((test) => ({ name: test.name, passed: test.passed, actual: test.actual }))).toEqual([
            { name: 'positive', passed: true, actual: 5 },
            { name: 'negative', passed: true, actual: 6 },
            { name: 'zero', passed: true, actual: 0 },
        ]);
        expect(workers).toHaveLength(1);
        expect(workers[0]?.terminated).toBe(true);
    });

    it('terminates a worker when the time limit expires', async () => {
        const workers: FakeWorker[] = [];
        class FakeWorker {
            onmessage: ((event: MessageEvent) => void) | null = null;
            onerror: ((event: ErrorEvent) => void) | null = null;
            terminated = false;
            constructor() { workers.push(this); }
            postMessage(): void { /* Deliberately never answer. */ }
            terminate(): void { this.terminated = true; }
        }
        vi.stubGlobal('Worker', FakeWorker);
        await expect(executeWithWorker('function add() {}', 'add', addTests, 20)).rejects.toEqual(
            new Error('Code execution exceeded 20 ms and was terminated.'),
        );
        expect(workers).toHaveLength(1);
        expect(workers[0]?.terminated).toBe(true);
    });
});

// Keep the extraction contract next to execution tests as a regression guard
// for responses containing prose and multiple fenced blocks.
describe('code block extraction', () => {
    it('selects the last JavaScript fence rather than the first', () => {
        const response = '```js\nfunction add(a, b) { return a - b; }\n```\nprose\n```typescript\nfunction add(a, b) { return a + b; }\n```';
        expect(extractLastCodeBlock(response)).toBe('function add(a, b) { return a + b; }\n');
    });
});
