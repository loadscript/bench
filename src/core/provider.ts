// core/provider.ts — OpenAI-compatible provider client for the bench engine.
//
// The bench fleet is DISCOVERED, not hardcoded: the dashboard asks the local
// inference provider's catalog endpoint (GET {provider}/v1/models) which
// models exist, then benchmarks any of them through the OpenAI-compatible
// chat-completions endpoint (POST {provider}/v1/chat/completions).
//
// DEPLOYMENT CONTEXT (mirrors distribution/chat-assistant/src/api/config.ts):
// the deployed provider is the Rust service, a SEPARATE process listening on
// LOCAL_AREA_NETWORK_PROVIDER_PORT. That constant is 8800 now; the TypeScript
// provider's own 6660 listener lives in @agentic/provider and is not consumed
// outside the provider. The base origin is assembled from
// LOCAL_AREA_NETWORK_HOST_NAME + LOCAL_AREA_NETWORK_PROVIDER_PORT — NOT the
// database port and not a static-host-relative path.
//
// Credentials never live here: the provider injects them server-side, so the
// browser sends no Authorization header (same pattern as
// distribution/chat-assistant/src/api/provider.ts:101-128).

import { isObject, isString } from '@presource/core';
import { LOCAL_AREA_NETWORK_HOST_NAME, LOCAL_AREA_NETWORK_PROVIDER_PORT } from '@config/environment';
import type { BenchGenerationOptions } from './types';

// Assembled provider origin: http://<LAN host>:<PROVIDER port>. The provider
// service owns the /providers/private/v1 route prefix
// (runtime/endpoint/provider/private/constant.ts BASE_URL), so the model
// catalog lives at {origin}/providers/private/v1/models and streaming
// completions at {origin}/providers/private/v1/chat/completions.
export const DEFAULT_PROVIDER_HOST = LOCAL_AREA_NETWORK_HOST_NAME;
export const DEFAULT_PROVIDER_PORT = LOCAL_AREA_NETWORK_PROVIDER_PORT;
export const DEFAULT_PROVIDER_ORIGIN = `http://${DEFAULT_PROVIDER_HOST}:${DEFAULT_PROVIDER_PORT}`;
// Full default base URL — the exact route prefix BASE_URL in
// runtime/endpoint/provider/private/constant.ts publishes.
export const DEFAULT_PROVIDER_URL = `${DEFAULT_PROVIDER_ORIGIN}/providers/private/v1`;

// One entry of the OpenAI-compatible /models catalog; only `id` is consumed
// by the bench (it is the routing key sent back as `model` on completions).
export type ProviderModel = {
    id: string;
    object?: string;
    created?: number;
    owned_by?: string;
    context_length?: number;
};

// Envelope returned by GET {provider}/models
// (runtime/endpoint/provider/private/models/service-route.ts:15-32).
export type ProviderModelsResponse = {
    object: 'list';
    data: ProviderModel[];
};

// Normalize a base URL: strip trailing slashes so `${base}/models` can never
// double up ('http://h:8800/v1/' + 'models' → '…v1//models').
const normalizeBaseUrl = (baseUrl: string): string => baseUrl.replace(/\/+$/, '');

// Provider errors use both an OpenAI-style string and an object with a
// diagnostic message. Keep the original text rather than replacing it with a
// generic HTTP/status message.
const providerErrorDiagnostic = (error: unknown): string | undefined => {
    if (isString(error) && error.length > 0) return error;
    if (isObject(error) && isString(error.message) && error.message.length > 0) return error.message;
    return undefined;
};

// Read a server error body when available, with a deterministic status
// fallback (mirrors distribution/chat-assistant/src/api/provider.ts:68-76).
const errorMessage = async (response: Response, fallback: string): Promise<string> => {
    try {
        const data = await response.json();
        const diagnostic = providerErrorDiagnostic(data?.error);
        if (diagnostic !== undefined) return diagnostic;
    } catch {
        // Non-JSON error body → the status-based fallback below still applies.
    }
    return `${fallback} (HTTP ${response.status})`;
};

/**
 * Fetches the model list from the provider's OpenAI-compatible catalog
 * (GET {baseUrl}/models). This list IS the bench fleet: every returned id is
 * a benchmarkable model, and the id is the exact `model` routing key the
 * chat-completions route expects.
 *
 * @param baseUrl - Provider base (defaults to the LAN provider origin).
 */
export async function fetchProviderModels(baseUrl: string = DEFAULT_PROVIDER_URL): Promise<ProviderModel[]> {
    const response = await fetch(`${normalizeBaseUrl(baseUrl)}/models`, { method: 'GET' });
    if (!response.ok) {
        throw new Error(await errorMessage(response, 'Failed to fetch provider models'));
    }
    const data = (await response.json()) as Partial<ProviderModelsResponse>;
    if (!Array.isArray(data.data)) {
        throw new Error('Provider models response did not include a data list');
    }
    return data.data;
}

// Shared streaming completion: POSTs the message list to the
// OpenAI-compatible chat-completions endpoint and parses the SSE frames.
// Both generate() (single user prompt) and generateConversation() (full
// history) funnel through here — the only difference is the messages array.
const streamCompletion = async (
    doFetch: typeof fetch,
    baseUrl: string,
    model: string,
    messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
    onUpdate?: (chunk: string) => void,
    signal?: AbortSignal,
    sampling?: BenchGenerationOptions
): Promise<import('./types').BenchGeneration> => {
    // SSE request — stream: true mirrors
    // distribution/chat-assistant/src/api/provider.ts:115-128.
    const response = await doFetch(`${normalizeBaseUrl(baseUrl)}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Cancellation: the run's signal aborts the request mid-stream —
        // reader.read() rejects and the error propagates to the runner,
        // which maps it to the canonical 'cancelled' run error.
        signal,
        body: JSON.stringify({
            model,
            stream: true,
            // OpenAI-compatible providers omit usage from streamed
            // responses unless explicitly opted in — request it so
            // the bench reports real token counts when available.
            stream_options: { include_usage: true },
            // Undefined fields are omitted by JSON.stringify, so legacy calls
            // that do not supply sampling retain their original payload.
            ...(sampling
                ? {
                      temperature: sampling.temperature,
                      top_p: sampling.topP,
                      max_tokens: sampling.maxTokens,
                      seed: sampling.seed,
                      n: sampling.n
                  }
                : {}),
            messages
        })
    });
    if (!response.ok) {
        throw new Error(await errorMessage(response, `Bench completion failed for ${model}`));
    }
    if (!response.body) {
        throw new Error('Bench completion returned no stream body');
    }

    // SSE parse loop (mirrors the reader loop in
    // library/cloud/src/agents/lightning-agent.ts:149-167):
    // decode incrementally, keep the partial tail so frames split
    // across network chunks are reassembled before parsing.
    //
    // STREAMING FORMAT (reasoning models): GLM/deepseek-style providers
    // stream the chain of thought in `delta.reasoning_content` (OpenRouter
    // style: `delta.reasoning`) FIRST, and only emit `delta.content` once
    // thinking finishes. Those reasoning chunks are real OUTPUT tokens:
    //   - the FIRST chunk of either kind is the true TTFT signal (measuring
    //     at the first `content` chunk bills the whole thinking phase into
    //     TTFT/prefill — observed as a bogus 58s TTFT with 0.4 tok/s
    //     prefill while the network tab showed streaming immediately);
    //   - they belong to the DECODE phase, so `onUpdate` fires for them too
    //     (live received-counter + decode window both start at the right
    //     moment);
    //   - they are accumulated separately in `reasoning` (NOT in `content`)
    //     so conversation replays (growing-context) stay pure continuations.
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    let reasoning = '';
    let usage: { promptTokens?: number; completionTokens?: number; totalTokens?: number } | undefined;
    let finishReason: string | undefined;

    // Parse one complete SSE data line. Keeping this as a closure lets the
    // final unterminated frame be processed after the reader closes as well.
    const processLine = (raw: string): void => {
        const line = raw.trim();
        if (!line.startsWith('data:')) return;
        const data = line.slice('data:'.length).trim();
        if (data.length === 0 || data === '[DONE]') return;
        const parsed = JSON.parse(data) as {
            choices?: Array<{
                delta?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown };
                finish_reason?: unknown;
            }>;
            usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; total_tokens?: unknown };
            error?: unknown;
        };
        // Mid-stream failure frames arrive without [DONE] and must reject the
        // generation so the Truth/core runners can record an execution error.
        if (parsed.error !== undefined && parsed.error !== null) {
            const diagnostic = providerErrorDiagnostic(parsed.error);
            throw new Error(diagnostic ?? 'Provider stream terminated');
        }
        const choice = parsed.choices?.[0];
        if (typeof choice?.finish_reason === 'string') finishReason = choice.finish_reason;
        const delta = choice?.delta;
        if (delta) {
            // Reasoning and answer content remain separate in the final shape,
            // while both kinds of output drive the streaming callback.
            const contentChunk = typeof delta.content === 'string' ? delta.content : '';
            const reasoningChunk =
                typeof delta.reasoning_content === 'string'
                    ? delta.reasoning_content
                    : typeof delta.reasoning === 'string'
                      ? delta.reasoning
                      : '';
            if (contentChunk.length > 0) {
                content += contentChunk;
                onUpdate?.(contentChunk);
            }
            if (reasoningChunk.length > 0) {
                reasoning += reasoningChunk;
                onUpdate?.(reasoningChunk);
            }
        }
        if (parsed.usage) {
            // Merge trailers defensively: a later partial usage frame must not
            // erase a completion count already reported by the provider.
            usage = {
                promptTokens:
                    typeof parsed.usage.prompt_tokens === 'number' ? parsed.usage.prompt_tokens : usage?.promptTokens,
                completionTokens:
                    typeof parsed.usage.completion_tokens === 'number'
                        ? parsed.usage.completion_tokens
                        : usage?.completionTokens,
                totalTokens:
                    typeof parsed.usage.total_tokens === 'number' ? parsed.usage.total_tokens : usage?.totalTokens
            };
        }
    };

    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            // SSE permits LF, CRLF, and CR line endings. Splitting all three
            // also handles a CRLF pair split between two network chunks: the
            // optional empty line produced by the second chunk is ignored.
            const lines = buffer.split(/\r\n|\r|\n/);
            buffer = lines.pop() ?? '';
            for (const raw of lines) processLine(raw);
        }
        // Some compatible servers omit the final newline. Flush the decoder
        // and parse that tail instead of silently dropping the finish reason.
        buffer += decoder.decode();
        if (buffer.length > 0) processLine(buffer);
    } catch (reason: unknown) {
        // Abandon the body so the connection never dangles on failure
        await reader.cancel().catch(() => undefined);
        throw reason;
    }

    return {
        content,
        // Reasoning text only when the stream actually carried some — plain
        // models keep the exact same generation shape as before
        ...(reasoning.length > 0 ? { reasoning } : {}),
        ...(finishReason ? { finishReason } : {}),
        model,
        usage
    };
};

/**
 * Builds a streaming BenchProvider bound to a specific model id on the
 * OpenAI-compatible chat-completions endpoint. Streams the SSE frames and
 * invokes `onUpdate` per content delta so the bench engine records TTFT.
 * Also exposes `generateConversation` — the same transport driven with a
 * full message history (the growing-context scenario's continuation form).
 *
 * Injected deps (fetch/sleep) exist purely for deterministic tests — the
 * defaults are the real global fetch and the no-op instant resolve.
 *
 * @param model   - The catalog model id (routing key for the provider).
 * @param options - { baseUrl? } — provider base, defaults to the LAN origin.
 */
export const createHttpProvider = (
    model: string,
    options: { baseUrl?: string; fetchImpl?: typeof fetch } = {}
): import('./types').BenchProvider => {
    const baseUrl = options.baseUrl ?? DEFAULT_PROVIDER_URL;
    const doFetch = options.fetchImpl ?? fetch;

    return {
        model,
        generate: async (
            prompt: string,
            onUpdate?: (chunk: string) => void,
            signal?: AbortSignal,
            sampling?: BenchGenerationOptions
        ) =>
            // Single-prompt form: one user message wraps the prompt
            streamCompletion(doFetch, baseUrl, model, [{ role: 'user', content: prompt }], onUpdate, signal, sampling),
        generateConversation: async (
            messages,
            onUpdate?: (chunk: string) => void,
            signal?: AbortSignal,
            sampling?: BenchGenerationOptions
        ) =>
            // Conversation form: the FULL accumulated history is resent every
            // call — strict continuation for per-lane prefix reuse
            streamCompletion(doFetch, baseUrl, model, messages, onUpdate, signal, sampling)
    };
};
