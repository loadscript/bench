// truth/runner.ts — cancellable one-shot and full-history conversation execution.
// Models run concurrently, questions run sequentially per model, and every
// multi-turn request receives the complete accumulated message history.
import { AGENTIC_BENCHMARK_NAME } from './branding';
import {
    isRespondLikeToolName,
    markTruthAnswerGrading,
    parseTruthAnswerResponse,
    prepareTruthAnswerResponse,
    withTruthAnswerProtocol,
    type TruthAnswerPreparation,
} from './answer';
import { gradeTruthTask, isTruthExactObjectResponse } from './grader';
import { codeDiagnosticValue } from './code-runtime';
import { TRUTH_TASKS } from './tasks';
import type {
    BenchGeneration,
    BenchGenerationOptions,
    BenchMessage,
    BenchProvider,
} from '../core/types';
import type {
    TruthCodeRuntimeInput,
    TruthGradeResult,
    TruthGradingContext,
    TruthTask,
    TruthTaskId,
    TruthTaskTurn,
    TruthTaskTurnMessage,
    TruthTool,
    TruthToolSimulationContext,
    TruthToolTraceEntry,
    TruthTranscriptMessage,
    TruthTurnResult,
} from './types';

export const TRUTH_DEFAULT_GENERATION_SETTINGS: Readonly<TruthGenerationSettings> = {
    temperature: 1,
    topP: 0.95,
    maxTokens: 32768,
    seed: 1000,
};

export type TruthGenerationSettings = {
    temperature: number;
    topP: number;
    maxTokens: number;
    seed: number;
};

/** Generation sampling plus optional runner-only conversation caps. */
export type TruthConversationSettings = Partial<TruthGenerationSettings> & {
    maxTurns?: number;
    maxToolCalls?: number;
};

export type TruthTaskRunState = 'correct' | 'incorrect' | 'limit' | 'error';
export type TruthTokenSource = 'provider' | 'estimate';
export type TruthRunnerStatus = 'idle' | 'running' | 'complete' | 'stopped' | 'error';

export interface TruthTaskResult {
    modelId: string;
    taskId: TruthTaskId;
    state: TruthTaskRunState;
    /** Final answer content, or partial streamed text for an error. */
    response: string;
    reasoning?: string;
    gradeDetail?: string;
    /** Completion tokens are aggregated across every conversation turn. */
    completionTokens?: number;
    promptTokens?: number;
    totalTokens?: number;
    tokenSource?: TruthTokenSource;
    /** Total question wall time, including every turn and final grading. */
    durationMs: number;
    finishReason?: string;
    error?: string;
    /** Optional conversation artifacts for progressive dashboard display. */
    transcript?: readonly TruthTranscriptMessage[];
    turns?: readonly TruthTurnResult[];
    turnDurationsMs?: readonly number[];
    toolTrace?: readonly TruthToolTraceEntry[];
    /** Alias for consumers that prefer tool-call-oriented naming. */
    toolCalls?: readonly TruthToolTraceEntry[];
}

export interface TruthRunnerModel {
    id: string;
    label: string;
    provider: BenchProvider;
}

export interface TruthRunnerCallbacks {
    onRunStart?: (models: readonly TruthRunnerModel[]) => void;
    /** Called once for each independent model execution segment. */
    onModelStart?: (modelId: string) => void;
    /** Actual per-model wall time, including stop/error completion. */
    onModelComplete?: (modelId: string, elapsedMs: number) => void;
    onTaskStart?: (modelId: string, taskId: TruthTaskId) => void;
    /** `streamedOutput` is answer + reasoning in arrival order for inspection. */
    onProgress?: (
        modelId: string,
        taskId: TruthTaskId,
        streamedOutput: string,
        estimatedCompletionTokens: number,
    ) => void;
    onTaskComplete?: (modelId: string, result: TruthTaskResult) => void;
    onTaskStop?: (modelId: string, taskId: TruthTaskId) => void;
    onStatusChange?: (status: TruthRunnerStatus) => void;
}

export interface TruthRunnerRunOptions {
    models: readonly TruthRunnerModel[];
    /** Defaults to the discovered suite; injected suites may have any size. */
    tasks?: readonly TruthTask[];
    settings?: TruthConversationSettings;
    runtime?: TruthCodeRuntimeInput;
    grade?: (
        task: TruthTask,
        response: string,
        runtime?: TruthCodeRuntimeInput,
        context?: TruthGradingContext,
    ) => Promise<TruthGradeResult> | TruthGradeResult;
    clock?: () => number;
    callbacks?: TruthRunnerCallbacks;
    /** Optional run-wide caps and external cancellation. */
    maxTurns?: number;
    maxToolCalls?: number;
    signal?: AbortSignal;
}

interface TruthModelExecution {
    startedAt: number;
    completed: boolean;
}

interface TruthRunContext {
    runId: number;
    controller: AbortController;
    settings: TruthGenerationSettings;
    tasks: readonly TruthTask[];
    runtime?: TruthCodeRuntimeInput;
    grade: NonNullable<TruthRunnerRunOptions['grade']>;
    clock: () => number;
    callbacks?: TruthRunnerCallbacks;
    isCurrent: () => boolean;
    models: Map<string, TruthModelExecution>;
    maxTurns?: number;
    maxToolCalls: number;
}

interface TruthStreamState {
    output: string;
    tokens: number;
}

export const TRUTH_DEFAULT_MAX_MODEL_CALLS = 16;
export const TRUTH_DEFAULT_MAX_TOOL_CALLS = 16;

const defaultClock = (): number => {
    const perf = globalThis.performance as { now?: () => number } | undefined;
    return perf?.now ? perf.now() : Date.now();
};

const finiteNumber = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const capNumber = (value: unknown, fallback: number, minimum: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(minimum, Math.floor(value)) : fallback;

/** Sanitize operator settings without changing the documented defaults. */
export function normalizeTruthGenerationSettings(
    settings?: TruthConversationSettings,
): TruthGenerationSettings {
    const normalized: TruthGenerationSettings = {
        temperature: Math.max(
            0,
            finiteNumber(settings?.temperature, TRUTH_DEFAULT_GENERATION_SETTINGS.temperature),
        ),
        topP: Math.min(
            1,
            Math.max(0, finiteNumber(settings?.topP, TRUTH_DEFAULT_GENERATION_SETTINGS.topP)),
        ),
        maxTokens: Math.max(
            1,
            Math.floor(finiteNumber(settings?.maxTokens, TRUTH_DEFAULT_GENERATION_SETTINGS.maxTokens)),
        ),
        seed: Math.max(
            0,
            Math.floor(finiteNumber(settings?.seed, TRUTH_DEFAULT_GENERATION_SETTINGS.seed)),
        ),
    };
    return normalized;
}

const providerCompletionTokens = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : undefined;

const providerPromptTokens = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : undefined;

const providerTotalTokens = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : undefined;

const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

const finishReasonOf = (generation: BenchGeneration): string | undefined =>
    typeof generation.finishReason === 'string'
        ? generation.finishReason
        : typeof generation.finish_reason === 'string'
          ? generation.finish_reason
          : undefined;

const isLimitReason = (reason: string | undefined): boolean =>
    reason === 'length' || reason === 'max_tokens';

const estimateCompletionTokens = (content: string, reasoning = ''): number =>
    Math.ceil((content.length + reasoning.length) / 4);

const generationOptions = (
    context: TruthRunContext,
    taskIndex: number,
): BenchGenerationOptions => ({
    temperature: context.settings.temperature,
    topP: context.settings.topP,
    maxTokens: context.settings.maxTokens,
    // Suite position, rather than a string ID, keeps injected/reordered seeds stable.
    seed: context.settings.seed + taskIndex,
    n: 1,
});

const isMultiTurnTask = (task: TruthTask): boolean =>
    Boolean(
        (task.turns && task.turns.length > 0)
        || (task.tools && task.tools.length > 0)
        || task.maxTurns !== undefined
        || task.maxModelCalls !== undefined
        || task.maxToolCalls !== undefined
        || (task as TruthTask & { multiTurn?: boolean }).multiTurn,
    );

const maxModelCalls = (task: TruthTask, context: TruthRunContext): number => {
    const requested = task.maxModelCalls ?? task.maxTurns ?? TRUTH_DEFAULT_MAX_MODEL_CALLS;
    const taskCap = Number.isFinite(requested) ? Math.max(1, Math.floor(requested)) : TRUTH_DEFAULT_MAX_MODEL_CALLS;
    return context.maxTurns === undefined ? taskCap : Math.min(taskCap, context.maxTurns);
};

const scriptedContent = (turn: TruthTaskTurn): string =>
    typeof turn === 'string' ? turn : turn.content ?? turn.prompt ?? turn.user ?? '';

const turnMessage = (turn: TruthTaskTurn): TruthTaskTurnMessage | undefined =>
    typeof turn === 'string' ? undefined : turn;

// Exact object answers are matched before the respond protocol is interpreted.
// The preparation object is also attached to the grading context so the default
// grader does not normalize an already-normalized answer a second time.
const prepareRunnerAnswer = (task: TruthTask, response: string): TruthAnswerPreparation =>
    prepareTruthAnswerResponse(response, isTruthExactObjectResponse(task, response));

const markRunnerAnswer = (
    context: TruthGradingContext,
    preparation: TruthAnswerPreparation,
): TruthGradingContext => {
    markTruthAnswerGrading(context, preparation);
    return context;
};

export interface TruthTextualToolCall {
    name: string;
    arguments: unknown;
    raw: Record<string, unknown>;
}

export type TruthTextualToolCallParse =
    | { status: 'none' }
    | { status: 'call'; call: TruthTextualToolCall }
    | { status: 'malformed'; error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

const callFromObject = (value: Record<string, unknown>): TruthTextualToolCallParse => {
    const nested = isRecord(value.function)
        ? value.function
        : isRecord(value.tool_call)
          ? value.tool_call
          : isRecord(value.toolCall)
            ? value.toolCall
            : undefined;
    const toolValue = value.tool ?? value.toolName ?? value.tool_name ?? nested?.name;
    const hasArguments = 'arguments' in value || 'args' in value || 'input' in value
        || (nested !== undefined && ('arguments' in nested || 'args' in nested || 'input' in nested));
    const name = typeof toolValue === 'string' && toolValue.trim()
        ? toolValue.trim()
        : typeof value.name === 'string' && value.name.trim() && (hasArguments || value.type === 'tool_call' || nested !== undefined)
          ? value.name.trim()
          : typeof nested?.name === 'string' && nested.name.trim()
            ? nested.name.trim()
            : undefined;
    const hasToolMarker = 'tool' in value || 'toolName' in value || 'tool_name' in value
        || 'tool_call' in value || 'toolCall' in value || value.type === 'tool_call' || nested !== undefined;
    if (!name) {
        if (hasToolMarker || hasArguments && typeof value.name === 'string') {
            return { status: 'malformed', error: 'The textual tool call has no valid tool name.' };
        }
        return { status: 'none' };
    }
    const args = nested
        ? nested.arguments ?? nested.args ?? nested.input ?? {}
        : value.arguments ?? value.args ?? value.input ?? {};
    return {
        status: 'call',
        call: { name, arguments: args, raw: value },
    };
};

/** Extract the first balanced JSON object embedded in prose. */
const embeddedJsonObject = (text: string): string | undefined => {
    for (let start = 0; start < text.length; start += 1) {
        if (text[start] !== '{') continue;
        let depth = 0;
        let quoted = false;
        let escaped = false;
        for (let end = start; end < text.length; end += 1) {
            const character = text[end];
            if (quoted) {
                if (escaped) escaped = false;
                else if (character === '\\') escaped = true;
                else if (character === '"') quoted = false;
                continue;
            }
            if (character === '"') { quoted = true; continue; }
            if (character === '{') depth += 1;
            if (character === '}') {
                depth -= 1;
                if (depth === 0) return text.slice(start, end + 1);
            }
        }
    }
    return undefined;
};

/**
 * Parse a raw JSON object or one JSON/tool fence. Ordinary JSON answers remain
 * ordinary answers unless they contain an explicit tool marker.
 */
export function parseTextualToolCall(response: string): TruthTextualToolCallParse {
    if (typeof response !== 'string') return { status: 'none' };
    const trimmed = response.trim();
    if (!trimmed) return { status: 'none' };

    const fencePattern = /```([^\r\n`]*)\r?\n?([\s\S]*?)```/g;
    const fences = [...trimmed.matchAll(fencePattern)];
    let jsonText: string | undefined;
    if (fences.length === 1) {
        const language = fences[0]?.[1]?.trim().toLowerCase() ?? '';
        const body = fences[0]?.[2]?.trim() ?? '';
        if (!language || ['json', 'tool', 'tool_call'].includes(language)) {
            if (body.startsWith('{')) jsonText = body;
        }
    } else if (fences.length > 1) {
        return { status: 'none' };
    }
    if (jsonText === undefined) {
        const embedded = embeddedJsonObject(trimmed);
        jsonText = embedded ?? (trimmed.startsWith('{') ? trimmed : undefined);
    }
    if (jsonText === undefined) return { status: 'none' };

    let parsed: unknown;
    try {
        parsed = JSON.parse(jsonText);
    } catch {
        return { status: 'malformed', error: 'The textual JSON tool call is malformed.' };
    }
    if (!isRecord(parsed)) return { status: 'none' };
    return callFromObject(parsed);
}

/** Alias with a shorter name for plugin/tests that use tool-call terminology. */
export const parseTruthToolCall = parseTextualToolCall;

const jsonSafe = (value: unknown): unknown => codeDiagnosticValue(value);

/** Canonical simulated tool-result user message used in full history. */
export function formatToolResultMessage(name: string, result: unknown): string {
    return JSON.stringify({ tool: name, result: jsonSafe(result) ?? null });
}

const simulateTool = (
    tool: TruthTool,
    args: unknown,
    context: TruthToolSimulationContext,
): unknown | Promise<unknown> => {
    const simulator = tool.simulate ?? tool.handler ?? tool.execute;
    if (simulator) return simulator(args, context);
    const results = tool.results;
    if (results) {
        const argsKey = JSON.stringify(args) ?? String(args);
        const namedKey = isRecord(args)
            ? [args.key, args.name, args.query, args.id, args.city].find((value): value is string => typeof value === 'string')
            : undefined;
        const key = [argsKey, namedKey].find((candidate) =>
            candidate !== undefined && Object.prototype.hasOwnProperty.call(results, candidate),
        );
        if (key === undefined) throw new Error(`No simulated result for arguments ${argsKey}.`);
        return results[key];
    }
    if ('result' in tool) return tool.result;
    throw new Error(`Tool “${tool.name}” has no deterministic simulator or result.`);
};

/** Owns one cancellable suite run at a time. */
export class TruthSuiteRunner {
    private sequence = 0;
    private controller: AbortController | null = null;
    private active = false;
    private callbacks: TruthRunnerCallbacks | undefined;
    private activeContext: TruthRunContext | null = null;
    private activeTasks = new Map<string, TruthTaskId>();

    get isRunning(): boolean {
        return this.active;
    }

    private completeModel(context: TruthRunContext, modelId: string): void {
        const execution = context.models.get(modelId);
        if (!execution || execution.completed) return;
        execution.completed = true;
        if (!context.callbacks?.onModelComplete) return;
        const elapsedMs = Math.max(0, context.clock() - execution.startedAt);
        context.callbacks.onModelComplete(modelId, elapsedMs);
    }

    /** Abort the active transport and invalidate every late callback/promise. */
    stop(): void {
        if (!this.active && !this.controller) return;
        const context = this.activeContext;
        const callbacks = context?.callbacks ?? this.callbacks;
        const controller = this.controller;
        const stoppedTasks = [...this.activeTasks.entries()];
        this.sequence += 1;
        this.active = false;
        this.controller = null;
        this.activeContext = null;
        this.callbacks = undefined;
        this.activeTasks.clear();
        controller?.abort();
        for (const [modelId, taskId] of stoppedTasks) callbacks?.onTaskStop?.(modelId, taskId);
        if (context) {
            for (const modelId of context.models.keys()) this.completeModel(context, modelId);
        }
        callbacks?.onStatusChange?.('stopped');
    }

    async run(options: TruthRunnerRunOptions): Promise<void> {
        if (this.active) throw new Error('A Truth suite run is already in progress.');
        if (options.models.length === 0) throw new Error(`Select at least one model before running ${AGENTIC_BENCHMARK_NAME}.`);
        const tasks = options.tasks ?? TRUTH_TASKS;
        if (tasks.length === 0) throw new Error('The Truth task suite is empty.');

        const runId = ++this.sequence;
        const controller = new AbortController();
        const callbacks = options.callbacks;
        const context: TruthRunContext = {
            runId,
            controller,
            settings: normalizeTruthGenerationSettings(options.settings),
            tasks,
            runtime: options.runtime,
            grade: options.grade ?? gradeTruthTask,
            clock: options.clock ?? defaultClock,
            callbacks,
            models: new Map(),
            maxTurns: options.maxTurns !== undefined || options.settings?.maxTurns !== undefined
                ? capNumber(options.maxTurns ?? options.settings?.maxTurns, TRUTH_DEFAULT_MAX_MODEL_CALLS, 1)
                : undefined,
            maxToolCalls: capNumber(
                options.maxToolCalls ?? options.settings?.maxToolCalls,
                TRUTH_DEFAULT_MAX_TOOL_CALLS,
                0,
            ),
            isCurrent: () =>
                this.active
                && this.sequence === runId
                && !controller.signal.aborted,
        };

        this.active = true;
        this.controller = controller;
        this.callbacks = callbacks;
        this.activeContext = context;
        this.activeTasks.clear();
        const abortFromOutside = (): void => {
            if (this.sequence === runId) this.stop();
        };
        options.signal?.addEventListener('abort', abortFromOutside, { once: true });
        if (options.signal?.aborted) abortFromOutside();

        try {
            if (!context.isCurrent()) return;
            callbacks?.onRunStart?.(options.models);
            callbacks?.onStatusChange?.('running');
            await Promise.all(options.models.map((model) => this.runModel(model, context)));
            if (context.isCurrent()) callbacks?.onStatusChange?.('complete');
        } catch {
            if (context.isCurrent()) {
                controller.abort();
                for (const [modelId, taskId] of this.activeTasks) callbacks?.onTaskStop?.(modelId, taskId);
                this.activeTasks.clear();
                for (const modelId of context.models.keys()) this.completeModel(context, modelId);
                callbacks?.onStatusChange?.('error');
            }
        } finally {
            options.signal?.removeEventListener('abort', abortFromOutside);
            if (this.sequence === runId) {
                this.active = false;
                this.controller = null;
                this.callbacks = undefined;
                this.activeContext = null;
                this.activeTasks.clear();
            }
        }
    }

    private async runModel(model: TruthRunnerModel, context: TruthRunContext): Promise<void> {
        const { callbacks, tasks } = context;
        const execution: TruthModelExecution = { startedAt: context.clock(), completed: false };
        context.models.set(model.id, execution);
        callbacks?.onModelStart?.(model.id);
        try {
            for (let taskIndex = 0; taskIndex < tasks.length; taskIndex += 1) {
                if (!context.isCurrent()) return;
                const task = tasks[taskIndex];
                if (!task) continue;
                const taskId = String(task.id);
                this.activeTasks.set(model.id, taskId);
                callbacks?.onTaskStart?.(model.id, taskId);
                const startedAt = context.clock();
                const stream: TruthStreamState = { output: '', tokens: 0 };
                try {
                    const result = isMultiTurnTask(task) || !model.provider.generate
                        ? await this.runConversation(model, task, taskIndex, context, startedAt, stream)
                        : await this.runOneShot(model, task, taskIndex, context, startedAt, stream);
                    if (!result || !context.isCurrent()) return;
                    callbacks?.onTaskComplete?.(model.id, result);
                } catch (error) {
                    if (!context.isCurrent()) return;
                    callbacks?.onTaskComplete?.(model.id, {
                        modelId: model.id,
                        taskId,
                        state: 'error',
                        response: stream.output,
                        ...(stream.tokens > 0
                            ? { completionTokens: stream.tokens, tokenSource: 'estimate' as const }
                            : {}),
                        durationMs: Math.max(0, context.clock() - startedAt),
                        error: errorMessage(error),
                    });
                } finally {
                    if (context.isCurrent()) this.activeTasks.delete(model.id);
                }
            }
        } finally {
            this.completeModel(context, model.id);
        }
    }

    private async runOneShot(
        model: TruthRunnerModel,
        task: TruthTask,
        taskIndex: number,
        context: TruthRunContext,
        startedAt: number,
        stream: TruthStreamState,
    ): Promise<TruthTaskResult | undefined> {
        const taskId = String(task.id);
        const promptedPrompt = withTruthAnswerProtocol(task.prompt);
        const generation = await model.provider.generate(
            promptedPrompt,
            (chunk) => {
                if (!context.isCurrent()) return;
                stream.output += chunk;
                stream.tokens = Math.ceil(stream.output.length / 4);
                context.callbacks?.onProgress?.(model.id, taskId, stream.output, stream.tokens);
            },
            context.controller.signal,
            generationOptions(context, taskIndex),
        );
        if (!context.isCurrent()) return undefined;

        const content = typeof generation?.content === 'string' ? generation.content : '';
        const reasoning = typeof generation?.reasoning === 'string' ? generation.reasoning : '';
        const finishReason = finishReasonOf(generation);
        const reportedTokens = providerCompletionTokens(generation?.usage?.completionTokens);
        const completionTokens = reportedTokens ?? estimateCompletionTokens(content, reasoning);
        const tokenSource: TruthTokenSource = reportedTokens === undefined ? 'estimate' : 'provider';
        // Preserve prompt/total usage on successful, limit, and empty responses;
        // previously these fields existed only on the one-shot grader-error path.
        const promptTokens = providerPromptTokens(generation?.usage?.promptTokens)
            ?? Math.ceil(promptedPrompt.length / 4);
        const totalTokens = providerTotalTokens(generation?.usage?.totalTokens)
            ?? completionTokens + promptTokens;
        // One-shot success previously retained only the final response. Snapshot
        // the same grading artifacts used for conversation results so audit
        // export can verify the complete prompt/answer exchange.
        const transcript: TruthTranscriptMessage[] = [
            { role: 'user', content: promptedPrompt },
            { role: 'assistant', content },
        ];
        const toolTrace: TruthToolTraceEntry[] = [];
        const toolCalls: TruthToolTraceEntry[] = [];
        const turns: TruthTurnResult[] = [];
        const base = {
            modelId: model.id,
            taskId,
            response: content,
            ...(reasoning ? { reasoning } : {}),
            completionTokens,
            promptTokens,
            totalTokens,
            tokenSource,
            ...(finishReason ? { finishReason } : {}),
            transcript: transcript.map((message) => ({ ...message })),
            turns: [...turns],
            turnDurationsMs: turns.map((turn) => turn.durationMs),
            toolTrace: [...toolTrace],
            toolCalls: [...toolCalls],
        };
        const isLimit = isLimitReason(finishReason);
        if (isLimit) {
            return {
                ...base,
                state: 'limit',
                gradeDetail: 'Generation reached the token limit; the response was not graded.',
                durationMs: Math.max(0, context.clock() - startedAt),
            };
        }
        if (content.length === 0) {
            return {
                ...base,
                state: 'incorrect',
                gradeDetail: 'The provider returned no answer content to grade.',
                durationMs: Math.max(0, context.clock() - startedAt),
            };
        }

        const preparation = prepareRunnerAnswer(task, content);
        if (preparation.error) {
            return {
                ...base,
                state: 'incorrect',
                gradeDetail: preparation.error,
                durationMs: Math.max(0, context.clock() - startedAt),
            };
        }
        const gradingContext = markRunnerAnswer({
            task,
            response: preparation.response,
            finalResponse: preparation.response,
            transcript,
            toolTrace,
            toolCalls,
            turns,
            runtime: context.runtime,
        }, preparation);
        try {
            // Pass the raw callback argument so delegation without a context
            // normalizes exactly once; the marked context remains normalized.
            const grade = await context.grade(task, content, context.runtime, gradingContext);
            if (!context.isCurrent()) return undefined;
            return {
                ...base,
                state: grade.status,
                gradeDetail: grade.detail,
                // Sampling after grading makes durationMs the complete question time.
                durationMs: Math.max(0, context.clock() - startedAt),
            };
        } catch (error) {
            // A grader failure happens after a successful provider generation.
            // Return that generation instead of the runModel fallback, which
            // only knows about streamed chunks and their estimates.
            if (!context.isCurrent()) return undefined;
            return {
                ...base,
                state: 'error',
                // Include the same artifact shape as conversation finalization,
                // while preserving the one-shot grading context exactly.
                durationMs: Math.max(0, context.clock() - startedAt),
                error: errorMessage(error),
                transcript: gradingContext.transcript.map((message) => ({ ...message })),
                turns: [...gradingContext.turns],
                turnDurationsMs: gradingContext.turns.map((turn) => turn.durationMs),
                toolTrace: [...gradingContext.toolTrace],
                toolCalls: [...gradingContext.toolCalls],
            };
        }
    }

    private async runConversation(
        model: TruthRunnerModel,
        task: TruthTask,
        taskIndex: number,
        context: TruthRunContext,
        startedAt: number,
        stream: TruthStreamState,
    ): Promise<TruthTaskResult | undefined> {
        const taskId = String(task.id);
        const initialPrompt = withTruthAnswerProtocol(task.prompt);
        const messages: BenchMessage[] = [{ role: 'user', content: initialPrompt }];
        const turns: TruthTurnResult[] = [];
        const toolTrace: TruthToolTraceEntry[] = [];
        let cap = maxModelCalls(task, context);
        const scriptedTurns = task.turns ?? [];
        let availableTools = [...(task.tools ?? [])];
        const taskToolCap = Math.min(
            task.maxToolCalls === undefined || !Number.isFinite(task.maxToolCalls)
                ? context.maxToolCalls
                : Math.max(0, Math.floor(task.maxToolCalls)),
            context.maxToolCalls,
        );
        let turnToolCap = context.maxToolCalls;
        let toolCallCount = 0;
        let turnToolCallCount = 0;
        let scriptedIndex = 0;
        let callCount = 0;
        let completionTokens = 0;
        let promptTokens = 0;
        let allProviderTokens = true;
        let finalContent = '';
        let finalReasoning = '';
        let finalFinishReason: string | undefined;

        const transcript = (): TruthTranscriptMessage[] => messages.map((message) => ({ ...message }));
        const finalize = async (
            state: TruthTaskRunState,
            detail?: string,
            shouldGrade = false,
            error?: string,
        ): Promise<TruthTaskResult | undefined> => {
            if (!context.isCurrent()) return undefined;
            let grade: TruthGradeResult | undefined;
            if (shouldGrade && finalContent.length > 0 && !isLimitReason(finalFinishReason)) {
                const preparation = prepareRunnerAnswer(task, finalContent);
                if (preparation.error) {
                    grade = { status: 'incorrect', detail: preparation.error };
                } else {
                    const gradingContext = markRunnerAnswer({
                        task,
                        response: preparation.response,
                        finalResponse: preparation.response,
                        transcript: transcript(),
                        toolTrace: [...toolTrace],
                        toolCalls: [...toolTrace],
                        turns: [...turns],
                        runtime: context.runtime,
                    }, preparation);
                    // Keep the callback's response raw while exposing the
                    // normalized grading view through the marked context.
                    grade = await context.grade(task, finalContent, context.runtime, gradingContext);
                    if (!context.isCurrent()) return undefined;
                }
            }
            const resolvedState = grade?.status ?? state;
            return {
                modelId: model.id,
                taskId,
                state: resolvedState,
                response: finalContent || (state === 'error' ? stream.output : ''),
                ...(finalReasoning ? { reasoning: finalReasoning } : {}),
                ...(detail || grade ? { gradeDetail: grade?.detail ?? detail } : {}),
                completionTokens,
                promptTokens,
                totalTokens: completionTokens + promptTokens,
                tokenSource: allProviderTokens ? 'provider' : 'estimate',
                durationMs: Math.max(0, context.clock() - startedAt),
                ...(finalFinishReason ? { finishReason: finalFinishReason } : {}),
                ...(error ? { error } : {}),
                transcript: transcript(),
                turns: [...turns],
                turnDurationsMs: turns.map((turn) => turn.durationMs),
                toolTrace: [...toolTrace],
                toolCalls: [...toolTrace],
            };
        };

        if (typeof model.provider.generateConversation !== 'function') {
            return finalize(
                'error',
                `Provider ${model.id} does not support generateConversation required by multi-turn task ${taskId}.`,
                false,
                `Provider ${model.id} does not support generateConversation required by multi-turn task ${taskId}.`,
            );
        }

        try {
            while (context.isCurrent()) {
                if (callCount >= cap) {
                    return finalize(
                        'limit',
                        `Generation reached the ${cap}-call turn cap; the response was not graded.`,
                    );
                }
                const turnStartedAt = context.clock();
                const generation = await model.provider.generateConversation(
                    messages.map((message) => ({ ...message })),
                    (chunk) => {
                        if (!context.isCurrent()) return;
                        stream.output += chunk;
                        stream.tokens = Math.ceil(stream.output.length / 4);
                        context.callbacks?.onProgress?.(model.id, taskId, stream.output, stream.tokens);
                    },
                    context.controller.signal,
                    generationOptions(context, taskIndex),
                );
                if (!context.isCurrent()) return undefined;
                callCount += 1;
                const content = typeof generation?.content === 'string' ? generation.content : '';
                const reasoning = typeof generation?.reasoning === 'string' ? generation.reasoning : '';
                const finishReason = finishReasonOf(generation);
                const reportedCompletion = providerCompletionTokens(generation?.usage?.completionTokens);
                const reportedPrompt = providerPromptTokens(generation?.usage?.promptTokens);
                const turnCompletion = reportedCompletion ?? estimateCompletionTokens(content, reasoning);
                const turnPrompt = reportedPrompt ?? Math.ceil(messages.reduce((sum, message) => sum + message.content.length, 0) / 4);
                completionTokens += turnCompletion;
                promptTokens += turnPrompt;
                // tokenSource describes completion usage; prompt usage may be
                // estimated independently when a provider omits prompt_tokens.
                if (reportedCompletion === undefined) allProviderTokens = false;
                finalContent = content;
                finalReasoning = reasoning;
                finalFinishReason = finishReason;
                messages.push({ role: 'assistant', content });
                const turn: TruthTurnResult = {
                    turn: callCount,
                    durationMs: Math.max(0, context.clock() - turnStartedAt),
                    response: content,
                    ...(reasoning ? { reasoning } : {}),
                    completionTokens: turnCompletion,
                    promptTokens: turnPrompt,
                    ...(finishReason ? { finishReason } : {}),
                };
                turns.push(turn);

                if (isLimitReason(finishReason)) {
                    return finalize(
                        'limit',
                        'Generation reached the token limit; the response was not graded.',
                    );
                }

                // Parse the generic tool shape before protocol validation so an
                // authored case-variant tool (for example `Respond`) reaches
                // its exact declared-name dispatch instead of being rejected as
                // a malformed canonical respond envelope.
                const exactObjectMatch = isTruthExactObjectResponse(task, content);
                let parsed = parseTextualToolCall(content);
                const parsedName = parsed.status === 'call' ? parsed.call.name : undefined;
                const authoredRespond = !exactObjectMatch && parsedName !== undefined
                    && availableTools.some((tool) =>
                        tool.name === parsedName && isRespondLikeToolName(tool.name));
                const answerSubmission = authoredRespond || exactObjectMatch
                    ? { status: 'none' } as const
                    : parseTruthAnswerResponse(content);
                if (answerSubmission.status === 'malformed') {
                    return finalize('incorrect', answerSubmission.error);
                }
                if (!authoredRespond && (answerSubmission.status === 'valid' || exactObjectMatch)) {
                    // Exact whole-object answers take precedence over every
                    // tool-shaped object. Non-exact tasks still dispatch their
                    // genuine simulated tools normally.
                    parsed = { status: 'none' };
                }
                if (parsed.status === 'malformed') {
                    return finalize('incorrect', parsed.error);
                }
                if (parsed.status === 'call') {
                    const name = parsed.call.name;
                    turn.toolName = name;
                    const tool = availableTools.find((candidate) => candidate.name === name);
                    if (!tool) {
                        toolTrace.push({
                            turn: callCount,
                            name,
                            tool: name,
                            arguments: parsed.call.arguments,
                            args: parsed.call.arguments,
                            status: 'error',
                            error: `Unknown tool “${name}”.`,
                        });
                        return finalize('incorrect', `Unknown tool “${name}”.`);
                    }
                    if (toolCallCount >= taskToolCap || turnToolCallCount >= turnToolCap) {
                        return finalize('limit', `Generation reached the simulated tool-call cap for task ${taskId}.`);
                    }
                    toolCallCount += 1;
                    turnToolCallCount += 1;
                    const trace: TruthToolTraceEntry = {
                        turn: callCount,
                        name,
                        tool: name,
                        arguments: parsed.call.arguments,
                        args: parsed.call.arguments,
                        status: 'simulated',
                    };
                    toolTrace.push(trace);
                    try {
                        const result = await simulateTool(tool, parsed.call.arguments, {
                            task,
                            transcript: transcript(),
                            turn: callCount,
                            signal: context.controller.signal,
                        });
                        if (!context.isCurrent()) return undefined;
                        trace.result = jsonSafe(result);
                        messages.push({ role: 'user', content: formatToolResultMessage(name, trace.result) });
                    } catch (error) {
                        trace.status = 'error';
                        trace.error = errorMessage(error);
                        return finalize('incorrect', `Tool “${name}” simulation failed: ${trace.error}`);
                    }
                    if (callCount >= cap) {
                        return finalize(
                            'limit',
                            `Generation reached the ${cap}-call turn cap; the response was not graded.`,
                        );
                    }
                    continue;
                }

                if (content.length === 0) {
                    return finalize('incorrect', 'The provider returned no answer content to grade.');
                }
                const nextTurn = scriptedTurns[scriptedIndex];
                if (nextTurn !== undefined) {
                    const message = turnMessage(nextTurn);
                    // Per-turn tools extend the task tools for this scripted
                    // turn; later turns start from the task-level tool set.
                    const toolMap = new Map((task.tools ?? []).map((tool) => [tool.name, tool]));
                    for (const tool of message?.tools ?? []) toolMap.set(tool.name, tool);
                    availableTools = [...toolMap.values()];
                    turnToolCallCount = 0;
                    turnToolCap = message?.maxToolCalls === undefined || !Number.isFinite(message.maxToolCalls)
                        ? context.maxToolCalls
                        : Math.min(Math.max(0, Math.floor(message.maxToolCalls)), context.maxToolCalls);
                    if (message?.maxTurns !== undefined && Number.isFinite(message.maxTurns)) {
                        cap = Math.min(cap, callCount + Math.max(1, Math.floor(message.maxTurns)));
                    }
                    messages.push({ role: 'user', content: scriptedContent(nextTurn) });
                    scriptedIndex += 1;
                    if (callCount >= cap) {
                        return finalize(
                            'limit',
                            `Generation reached the ${cap}-call turn cap; the response was not graded.`,
                        );
                    }
                    continue;
                }
                // Await grading inside the conversation try/catch. If a custom
                // grader throws, the catch finalizes an error result with the
                // already accumulated response, tokens, turns, and tool trace.
                return await finalize('incorrect', undefined, true);
            }
        } catch (error) {
            if (!context.isCurrent()) return undefined;
            return finalize('error', undefined, false, errorMessage(error));
        }
        return undefined;
    }
}
