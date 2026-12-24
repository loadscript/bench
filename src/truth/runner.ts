// truth/runner.ts — sequential-per-model, concurrent-across-model suite execution.
//
// Every model receives exactly one Quick attempt for every local task. Provider
// generations are graded only after they resolve; token-limit and error states
// never call the grader. A monotonically increasing run sequence makes Stop and
// unmount cleanup safe even when an older provider promise settles late.
import { gradeTruthTask } from './grader';
import { TRUTH_TASKS } from './tasks';
import type { BenchGenerationOptions, BenchProvider } from '../core/types';
import type {
    TruthCodeRuntimeInput,
    TruthGradeResult,
    TruthTask
} from './types';

export const TRUTH_DEFAULT_GENERATION_SETTINGS: Readonly<TruthGenerationSettings> = {
    temperature: 1,
    topP: 0.95,
    maxTokens: 32768,
    seed: 1000
};

export type TruthGenerationSettings = {
    temperature: number;
    topP: number;
    maxTokens: number;
    seed: number;
};

export type TruthTaskRunState = 'correct' | 'incorrect' | 'limit' | 'error';
export type TruthTokenSource = 'provider' | 'estimate';
export type TruthRunnerStatus = 'idle' | 'running' | 'complete' | 'stopped' | 'error';

export interface TruthTaskResult {
    modelId: string;
    taskId: number;
    state: TruthTaskRunState;
    /** Full answer content, or the partial streamed text for an error. */
    response: string;
    reasoning?: string;
    gradeDetail?: string;
    completionTokens?: number;
    tokenSource?: TruthTokenSource;
    durationMs: number;
    finishReason?: string;
    error?: string;
}

export interface TruthRunnerModel {
    id: string;
    label: string;
    provider: BenchProvider;
}

export interface TruthRunnerCallbacks {
    onRunStart?: (models: readonly TruthRunnerModel[]) => void;
    onTaskStart?: (modelId: string, taskId: number) => void;
    /** `streamedOutput` is answer + reasoning in arrival order for inspection. */
    onProgress?: (
        modelId: string,
        taskId: number,
        streamedOutput: string,
        estimatedCompletionTokens: number
    ) => void;
    onTaskComplete?: (modelId: string, result: TruthTaskResult) => void;
    onTaskStop?: (modelId: string, taskId: number) => void;
    onStatusChange?: (status: TruthRunnerStatus) => void;
}

export interface TruthRunnerRunOptions {
    models: readonly TruthRunnerModel[];
    /** Defaults to the offline 200-task suite; injectable for focused tests. */
    tasks?: readonly TruthTask[];
    settings?: Partial<TruthGenerationSettings>;
    runtime?: TruthCodeRuntimeInput;
    grade?: (task: TruthTask, response: string, runtime?: TruthCodeRuntimeInput) => Promise<TruthGradeResult>;
    clock?: () => number;
    callbacks?: TruthRunnerCallbacks;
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
}

const defaultClock = (): number => {
    const perf = globalThis.performance as { now?: () => number } | undefined;
    return perf?.now ? perf.now() : Date.now();
};

const finiteNumber = (value: unknown, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** Sanitize operator settings without changing the documented defaults. */
export function normalizeTruthGenerationSettings(
    settings?: Partial<TruthGenerationSettings>
): TruthGenerationSettings {
    return {
        temperature: Math.max(
            0,
            finiteNumber(settings?.temperature, TRUTH_DEFAULT_GENERATION_SETTINGS.temperature)
        ),
        topP: Math.min(
            1,
            Math.max(
                0,
                finiteNumber(settings?.topP, TRUTH_DEFAULT_GENERATION_SETTINGS.topP)
            )
        ),
        maxTokens: Math.max(
            1,
            Math.floor(
                finiteNumber(settings?.maxTokens, TRUTH_DEFAULT_GENERATION_SETTINGS.maxTokens)
            )
        ),
        seed: Math.max(
            0,
            Math.floor(finiteNumber(settings?.seed, TRUTH_DEFAULT_GENERATION_SETTINGS.seed))
        )
    };
}

const providerCompletionTokens = (value: unknown): number | undefined =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : undefined;

const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

/**
 * Owns one cancellable suite run at a time. Tasks are sequential within each
 * model queue; all selected model queues start together through Promise.all.
 */
export class TruthSuiteRunner {
    private sequence = 0;
    private controller: AbortController | null = null;
    private active = false;
    private callbacks: TruthRunnerCallbacks | undefined;
    private activeTasks = new Map<string, number>();

    get isRunning(): boolean {
        return this.active;
    }

    /** Abort the active transport and invalidate every late callback/promise. */
    stop(): void {
        if (!this.active && !this.controller) return;
        const callbacks = this.callbacks;
        const controller = this.controller;
        const stoppedTasks = [...this.activeTasks.entries()];
        // Invalidate before abort so a synchronous abort rejection cannot emit
        // into a newer run or overwrite the stopped state.
        this.sequence += 1;
        this.active = false;
        this.controller = null;
        this.callbacks = undefined;
        this.activeTasks.clear();
        controller?.abort();
        for (const [modelId, taskId] of stoppedTasks) callbacks?.onTaskStop?.(modelId, taskId);
        callbacks?.onStatusChange?.('stopped');
    }

    async run(options: TruthRunnerRunOptions): Promise<void> {
        if (this.active) throw new Error('A Truth suite run is already in progress.');
        if (options.models.length === 0) throw new Error('Select at least one model before running Truth Benchmark.');
        const tasks = options.tasks ?? TRUTH_TASKS;
        if (tasks.length === 0) throw new Error('The Truth task suite is empty.');

        const runId = ++this.sequence;
        const controller = new AbortController();
        const callbacks = options.callbacks;
        const settings = normalizeTruthGenerationSettings(options.settings);
        const context: TruthRunContext = {
            runId,
            controller,
            settings,
            tasks,
            runtime: options.runtime,
            grade: options.grade ?? gradeTruthTask,
            clock: options.clock ?? defaultClock,
            callbacks,
            isCurrent: () =>
                this.active &&
                this.sequence === runId &&
                !controller.signal.aborted
        };

        this.active = true;
        this.controller = controller;
        this.callbacks = callbacks;
        this.activeTasks.clear();

        try {
            callbacks?.onRunStart?.(options.models);
            callbacks?.onStatusChange?.('running');
            // Each queue is independent; no model waits for another model's
            // 200-task queue, while each queue itself remains sequential.
            await Promise.all(options.models.map((model) => this.runModel(model, context)));
            if (context.isCurrent()) callbacks?.onStatusChange?.('complete');
        } catch {
            if (context.isCurrent()) {
                for (const [modelId, taskId] of this.activeTasks) {
                    callbacks?.onTaskStop?.(modelId, taskId);
                }
                this.activeTasks.clear();
                callbacks?.onStatusChange?.('error');
            }
        } finally {
            // A newer run owns the fields after Stop + immediate restart.
            if (this.sequence === runId) {
                this.active = false;
                this.controller = null;
                this.callbacks = undefined;
                this.activeTasks.clear();
            }
        }
    }

    private async runModel(model: TruthRunnerModel, context: TruthRunContext): Promise<void> {
        const { callbacks, controller, tasks } = context;
        for (let taskIndex = 0; taskIndex < tasks.length; taskIndex += 1) {
            if (!context.isCurrent()) return;
            const task = tasks[taskIndex];
            this.activeTasks.set(model.id, task.id);
            callbacks?.onTaskStart?.(model.id, task.id);
            const startedAt = context.clock();
            let streamedOutput = '';
            let streamedTokens = 0;

            try {
                const generationOptions: BenchGenerationOptions = {
                    temperature: context.settings.temperature,
                    topP: context.settings.topP,
                    maxTokens: context.settings.maxTokens,
                    // The zero-based suite position, not the task id, determines
                    // the seed offset for injected/reordered task catalogs.
                    seed: context.settings.seed + taskIndex,
                    n: 1
                };
                const generation = await model.provider.generate(
                    task.prompt,
                    (chunk) => {
                        if (!context.isCurrent()) return;
                        streamedOutput += chunk;
                        streamedTokens = Math.ceil(streamedOutput.length / 4);
                        callbacks?.onProgress?.(
                            model.id,
                            task.id,
                            streamedOutput,
                            streamedTokens
                        );
                    },
                    controller.signal,
                    generationOptions
                );
                if (!context.isCurrent()) return;

                const content = typeof generation?.content === 'string' ? generation.content : '';
                const reasoning = typeof generation?.reasoning === 'string' ? generation.reasoning : '';
                const finishReason =
                    typeof generation?.finishReason === 'string'
                        ? generation.finishReason
                        : typeof generation?.finish_reason === 'string'
                          ? generation.finish_reason
                          : undefined;
                const reportedTokens = providerCompletionTokens(generation?.usage?.completionTokens);
                const completionTokens =
                    reportedTokens ?? Math.ceil((content.length + reasoning.length) / 4);
                const tokenSource: TruthTokenSource = reportedTokens === undefined ? 'estimate' : 'provider';
                const durationMs = Math.max(0, context.clock() - startedAt);
                const isLimit = finishReason === 'length' || finishReason === 'max_tokens';

                if (isLimit) {
                    callbacks?.onTaskComplete?.(model.id, {
                        modelId: model.id,
                        taskId: task.id,
                        state: 'limit',
                        response: content,
                        ...(reasoning ? { reasoning } : {}),
                        gradeDetail: 'Generation reached the token limit; the response was not graded.',
                        completionTokens,
                        tokenSource,
                        durationMs,
                        ...(finishReason ? { finishReason } : {})
                    });
                    continue;
                }

                if (content.length === 0) {
                    callbacks?.onTaskComplete?.(model.id, {
                        modelId: model.id,
                        taskId: task.id,
                        state: 'incorrect',
                        response: '',
                        ...(reasoning ? { reasoning } : {}),
                        gradeDetail: 'The provider returned no answer content to grade.',
                        completionTokens,
                        tokenSource,
                        durationMs,
                        ...(finishReason ? { finishReason } : {})
                    });
                    continue;
                }

                // Only a resolved, non-limit generation with answer content
                // reaches the parser/executor/grader pipeline.
                const grade = await context.grade(task, content, context.runtime);
                if (!context.isCurrent()) return;
                callbacks?.onTaskComplete?.(model.id, {
                    modelId: model.id,
                    taskId: task.id,
                    state: grade.status,
                    response: content,
                    ...(reasoning ? { reasoning } : {}),
                    gradeDetail: grade.detail,
                    completionTokens,
                    tokenSource,
                    durationMs,
                    ...(finishReason ? { finishReason } : {})
                });
            } catch (error) {
                if (!context.isCurrent()) return;
                callbacks?.onTaskComplete?.(model.id, {
                    modelId: model.id,
                    taskId: task.id,
                    state: 'error',
                    response: streamedOutput,
                    ...(streamedTokens > 0
                        ? { completionTokens: streamedTokens, tokenSource: 'estimate' as const }
                        : {}),
                    durationMs: Math.max(0, context.clock() - startedAt),
                    error: errorMessage(error)
                });
            } finally {
                if (context.isCurrent()) this.activeTasks.delete(model.id);
            }
        }
    }
}
