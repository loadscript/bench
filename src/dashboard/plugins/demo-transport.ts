// dashboard/plugins/demo-transport.ts — synthetic offline model adapters for
// the plugin fleet's `createProvider` injection point.
//
// The real plugin (model-bench.ts) binds createHttpProvider — the LAN
// transport. Stories/tests swap in THIS transport via createModelBenchPlugin's
// options or by building specs directly: it mimics a streaming chat completion
// (TTFT pause → word-by-word chunks → usage) without touching the network.
//
// Determinism: every delay routes through the injectable `sleep` — tests
// pass `async () => {}` so a full benchmark resolves instantly.
import { scriptPause } from '@presource/core';
import type { BenchGeneration, BenchMessage, BenchProvider } from '../../core';
import type { DemoCatalogModel } from './demo-catalog';

// Default sleep: real delays so dev/storybook runs animate (scriptPause from
// @presource/core keeps delay handling idiomatic with the rest of the stack).
const SLEEP = async (ms: number) => {
    await scriptPause(ms);
};

interface DemoToolResult {
    name: string;
    result: unknown;
}

const toolResultFromMessage = (message: BenchMessage): DemoToolResult | undefined => {
    if (message.role !== 'user' && message.role !== 'tool') return undefined;
    try {
        const parsed = JSON.parse(message.content) as unknown;
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
        const record = parsed as Record<string, unknown>;
        if (typeof record.tool !== 'string' || !('result' in record)) return undefined;
        return { name: record.tool, result: record.result };
    } catch {
        return undefined;
    }
};

interface DemoToolFixture {
    call: string;
    final: (result: unknown) => string | undefined;
}

const objectResult = (result: unknown): Record<string, unknown> | undefined =>
    result !== null && typeof result === 'object' && !Array.isArray(result)
        ? result as Record<string, unknown>
        : undefined;

// These are deterministic demo fixtures, not claims of model intelligence.
// The runner still owns parsing and local simulation; this transport only
// chooses the next synthetic assistant message from the actual conversation.
const fixtureForPrompt = (prompt: string): DemoToolFixture | undefined => {
    if (prompt.includes('Use the weather tool for Paris')) {
        return {
            call: '{"tool":"weather","arguments":{"city":"Paris"}}',
            final: (result) => {
                const value = objectResult(result);
                if (typeof value?.city !== 'string' || typeof value.temperatureC !== 'number') return undefined;
                return `${value.city}: ${value.temperatureC} °C.`;
            },
        };
    }
    if (prompt.includes('Call the add tool') && prompt.includes('"a":3') && prompt.includes('"b":4')) {
        return {
            call: '{"tool":"add","arguments":{"a":3,"b":4}}',
            final: (result) => {
                const total = objectResult(result)?.total;
                return typeof total === 'number' ? `The total is ${total}.` : undefined;
            },
        };
    }
    if (prompt.includes('Use the calculator tool') && prompt.includes('19') && prompt.includes('23')) {
        return {
            call: '{"tool":"calculator","arguments":{"a":19,"b":23}}',
            final: (result) => {
                const value = objectResult(result)?.value;
                return typeof value === 'number' ? String(value) : undefined;
            },
        };
    }
    return undefined;
};

const demoConversationContent = (messages: readonly BenchMessage[]): string | undefined => {
    const prompt = messages.find((message) => message.role === 'user')?.content ?? '';
    const fixture = fixtureForPrompt(prompt);
    if (!fixture) return undefined;
    // The runner appends a user/tool message containing the local simulation.
    // Resume from that complete history and use its actual result in the answer.
    const toolResult = [...messages].reverse().map(toolResultFromMessage).find((entry): entry is DemoToolResult => Boolean(entry));
    if (!toolResult) return fixture.call;
    return fixture.final(toolResult.result) ?? 'Unable to use the simulated result.';
};

/**
 * Builds a streaming BenchProvider that mimics the given latency profile.
 * Both single prompts and full conversation histories use the same synthetic
 * completion path, so Truth multi-turn demos execute without a network.
 */
export const createDemoTransport = (
    profile: DemoCatalogModel,
    sleep: (ms: number) => Promise<void> = SLEEP,
): BenchProvider => {
    const generateMessages = async (
        messages: readonly BenchMessage[],
        onUpdate?: (chunk: string) => void,
        signal?: AbortSignal,
    ): Promise<BenchGeneration> => {
        if (signal?.aborted) throw new Error('Demo generation aborted.');
        // First-token latency: the model "thinks" before its first chunk.
        await sleep(profile.ttftMs);
        if (signal?.aborted) throw new Error('Demo generation aborted.');

        const fixtureContent = demoConversationContent(messages);
        let content: string;
        let completionTokens: number;
        if (fixtureContent === undefined) {
            // General non-tool demos retain the original synthetic word stream.
            const words: string[] = [];
            for (let i = 0; i < profile.totalWords; i += 1) {
                if (signal?.aborted) throw new Error('Demo generation aborted.');
                const word = `w${i + 1}`;
                words.push(word);
                onUpdate?.(word);
                await sleep(profile.stepMs);
            }
            content = words.join(' ');
            completionTokens = words.length;
        } else {
            // Tool/demo answers stream their exact fixture text while retaining
            // deterministic chunk boundaries and cancellation checks.
            content = fixtureContent;
            const chunks = content.match(/\S+\s*/g) ?? [content];
            for (const chunk of chunks) {
                if (signal?.aborted) throw new Error('Demo generation aborted.');
                onUpdate?.(chunk);
                await sleep(profile.stepMs);
            }
            completionTokens = chunks.length;
        }

        // Estimate from every message in the complete conversation, including
        // prior assistant turns and local tool-result messages.
        const promptCharacters = messages.reduce((sum, message) => sum + message.content.length, 0);
        const promptTokens = Math.ceil(promptCharacters / 4);
        return {
            content,
            model: profile.id,
            usage: {
                promptTokens,
                completionTokens,
                totalTokens: promptTokens + completionTokens,
            },
        };
    };

    return {
        model: profile.id,
        generate: async (
            prompt: string,
            onUpdate?: (chunk: string) => void,
            signal?: AbortSignal,
        ): Promise<BenchGeneration> => generateMessages(
            [{ role: 'user', content: prompt }],
            onUpdate,
            signal,
        ),
        // Full-history continuation is intentionally the same demo transport;
        // callers can inspect the messages they receive in integration tests.
        generateConversation: async (
            messages: BenchMessage[],
            onUpdate?: (chunk: string) => void,
            signal?: AbortSignal,
        ): Promise<BenchGeneration> => generateMessages(messages, onUpdate, signal),
    };
};

/**
 * Runner wrapper that layers per-iteration failure injection on top of a
 * createDemoTransport stream: iteration N (1-indexed) matching the profile's
 * failIteration aborts with a synthetic upstream error. The runner in
 * ../../core captures the rejection as run.error — exactly the path a real
 * 503/timeout would take.
 */
export const createDemoBenchmark = (
    profile: DemoCatalogModel,
    sleep: (ms: number) => Promise<void> = SLEEP,
) => {
    const base = createDemoTransport(profile, sleep);
    let currentRun = 0;

    return {
        provider: {
            ...base,
            model: profile.id,
            generate: (prompt: string, onUpdate?: (chunk: string) => void, signal?: AbortSignal) => {
                currentRun += 1;
                // This is the designated flaky iteration → abort mid-stream
                if (profile.failIteration && currentRun === profile.failIteration) {
                    return Promise.reject(new Error('upstream 503: service unavailable (demo)'));
                }
                return base.generate(prompt, onUpdate, signal);
            }
        },
        // Exposed for tests to know when the flaky iteration will fire
        nextRun: () => currentRun + 1
    };
};
