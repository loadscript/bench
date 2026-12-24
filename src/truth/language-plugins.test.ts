import { describe, expect, it } from 'vitest';
import { createDemoTransport } from '../dashboard/plugins/demo-transport';
import type { DemoCatalogModel } from '../dashboard/plugins/demo-catalog';
import { createLocalTruthCodeRuntime } from './code-runtime';
import { gradeTruthTask } from './grader';
import { TRUTH_TASKS } from './tasks';

describe('language plugin correctness boundary', () => {
    it('executes TypeScript plugin questions with functional tests', async () => {
        const task = TRUTH_TASKS.find((candidate) =>
            candidate.category === 'typescript'
            && candidate.grader.type === 'coding'
            && candidate.grader.functionName === 'add',
        );
        if (!task || task.grader.type !== 'coding') throw new Error('Missing TypeScript plugin fixture');
        const result = await gradeTruthTask(
            task,
            '```typescript\nfunction add(a, b) { return a + b; }\n```',
            createLocalTruthCodeRuntime(),
        );
        expect(result).toEqual({
            status: 'correct',
            detail: `All ${task.grader.tests.length} grader-only functional test(s) passed for add.`,
        });
    });

    it('keeps non-native language graders independent of the JavaScript executor', async () => {
        const task = TRUTH_TASKS.find((candidate) =>
            candidate.category === 'python' && candidate.title === 'Python double',
        );
        if (!task) throw new Error('Missing Python plugin fixture');
        const runtime = async () => { throw new Error('native executor must not be called'); };
        const result = await gradeTruthTask(task, '```python\nprint(2)\n```', runtime);
        expect(result).toEqual({
            status: 'incorrect',
            detail: 'Expected exact answer “8”, received “```python\nprint(2)\n```”.',
        });
    });
});

describe('demo conversation transport', () => {
    it('executes full-history conversations with deterministic simulated output', async () => {
        const profile: DemoCatalogModel = {
            id: 'demo/test',
            object: 'model',
            ttftMs: 0,
            stepMs: 0,
            totalWords: 2,
        };
        const transport = createDemoTransport(profile, async () => {});
        const messages = [
            { role: 'user' as const, content: 'first prompt' },
            { role: 'assistant' as const, content: 'assistant reply' },
            { role: 'user' as const, content: 'last prompt' },
        ];
        const result = await transport.generateConversation?.(messages, undefined, undefined);
        expect(result?.content).toBe('w1 w2');
        expect(result?.usage).toEqual({
            promptTokens: 10,
            completionTokens: 2,
            totalTokens: 12,
        });
    });
});
