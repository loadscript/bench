// dashboard/truth/TruthDashboard.tsx — live integration of the discovered
// plugin suite, dynamically loaded model plugins, and the presentational board.
import React from 'react';
import { isNumber } from '@presource/core';
import { createHttpProvider, DEFAULT_PROVIDER_URL, type BenchProvider } from '../../core';
import {
    TRUTH_DEFAULT_GENERATION_SETTINGS,
    TruthSuiteRunner,
    type TruthGenerationSettings,
    type TruthRunnerCallbacks,
    type TruthRunnerModel,
    type TruthRunnerStatus,
    type TruthTaskResult,
    type TruthTokenSource,
} from '../../truth/runner';
import { AGENTIC_BENCHMARK_NAME } from '../../truth/branding';
import { TRUTH_SUITE, TRUTH_TASKS } from '../../truth/tasks';
import type { TruthSuiteMetadata, TruthTask } from '../../truth/types';
import { useBenchDashboard } from '../context';
import type { BenchPlugin } from '../framework';
import { buildTruthCatalog, type TruthTaskInput } from './catalog';
import { TruthBoard } from './TruthBoard';
import { TruthResultDialog } from './TruthResultDialog';
import { TruthSettingsDialog, type TruthSettingsModel } from './TruthSettingsDialog';
import type { TruthCellState, TruthModelView } from './types';

const MODEL_ACCENTS = ['#5eead4', '#93c5fd', '#c4b5fd'] as const;

interface TruthModelState {
    results: Record<string, TruthTaskResult>;
    streamed: Record<string, string>;
    recent: TruthCellState[];
    activeTaskId?: string;
    lastTaskId?: string;
    lastActivity?: number;
    currentTokens: number;
    currentTokenSource: TruthTokenSource;
    lastQuestionTokens?: number;
    lastQuestionDurationMs?: number;
    lastQuestionTokenSource?: TruthTokenSource;
    /** Wall time after onModelComplete; otherwise the recorded duration sum. */
    elapsedMs: number;
    elapsedIsFinal: boolean;
    categoryElapsedMs: Record<string, number>;
    modelStatus: TruthRunnerStatus;
}

const emptyModelState = (modelStatus: TruthRunnerStatus = 'idle'): TruthModelState => ({
    results: Object.create(null) as Record<string, TruthTaskResult>,
    streamed: Object.create(null) as Record<string, string>,
    recent: [],
    currentTokens: 0,
    currentTokenSource: 'estimate',
    elapsedMs: 0,
    elapsedIsFinal: false,
    categoryElapsedMs: Object.create(null) as Record<string, number>,
    modelStatus,
});

export interface TruthDashboardProps {
    plugins: readonly BenchPlugin[];
    pluginsDone?: boolean;
    /** Test seam; production discovers tasks from the supplied/default suite. */
    tasks?: readonly TruthTask[];
    /** Optional suite metadata; its tasks are used when tasks is omitted. */
    suite?: TruthSuiteMetadata;
    /** Optional conversation caps and cancellation for injected integrations. */
    maxTurns?: number;
    maxToolCalls?: number;
    signal?: AbortSignal;
    providerUrl?: string;
    providerError?: string;
    providerLoading?: boolean;
    onProviderUrlChange?: (url: string) => void;
    onLoadModels?: () => void;
}

type TargetMap = Record<string, { model: string; endpoint: string }>;
type DashboardRunnerCallbacks = TruthRunnerCallbacks & {
    onModelStart?: (modelId: string) => void;
    onModelComplete?: (modelId: string, elapsedMs: number) => void;
};

const pluginBinding = (plugin: BenchPlugin) => plugin.entries[0];
const pluginEndpoint = (plugin: BenchPlugin, targets: TargetMap): string =>
    targets[plugin.id]?.endpoint?.trim() ||
    pluginBinding(plugin)?.endpoint?.trim() ||
    DEFAULT_PROVIDER_URL;
const pluginModel = (plugin: BenchPlugin, targets: TargetMap): string =>
    targets[plugin.id]?.model?.trim() || pluginBinding(plugin)?.model || plugin.id;

/** Build the same provider binding rules as the legacy scenario dispatcher. */
const providerForPlugin = (plugin: BenchPlugin, targets: TargetMap): BenchProvider | null => {
    if (!plugin.createProvider) return null;
    const binding = pluginBinding(plugin);
    const specModel = binding?.model ?? plugin.id;
    const specEndpoint = binding?.endpoint ?? DEFAULT_PROVIDER_URL;
    const targetModel = pluginModel(plugin, targets);
    const targetEndpoint = pluginEndpoint(plugin, targets);
    const untouched = targetModel === specModel && targetEndpoint === specEndpoint;
    return untouched ? plugin.createProvider() : createHttpProvider(targetModel, { baseUrl: targetEndpoint });
};

const finiteDuration = (value: unknown): number | undefined =>
    isNumber(value) && Number.isFinite(value) ? Math.max(0, value) : undefined;

/** Recompute category sums from results so Stop and late callbacks cannot drift. */
const timingForResults = (
    results: Readonly<Record<string, TruthTaskResult>>,
    catalog: ReturnType<typeof buildTruthCatalog>,
): { categoryElapsedMs: Record<string, number>; recordedElapsedMs: number } => {
    const categoryElapsedMs = Object.create(null) as Record<string, number>;
    let recordedElapsedMs = 0;
    for (const result of Object.values(results)) {
        const taskId = String(result.taskId);
        const categoryId = catalog.categoryByTaskId.get(taskId);
        if (!categoryId) continue;
        const duration = finiteDuration(result.durationMs) ?? 0;
        categoryElapsedMs[categoryId] = (categoryElapsedMs[categoryId] ?? 0) + duration;
        recordedElapsedMs += duration;
    }
    return { categoryElapsedMs, recordedElapsedMs };
};

/** Live Truth suite host mounted by BenchDashboard's default variant. */
export function TruthDashboard({
    plugins,
    pluginsDone = true,
    tasks,
    suite,
    maxTurns,
    maxToolCalls,
    signal,
    providerUrl,
    providerError,
    providerLoading,
    onProviderUrlChange,
    onLoadModels,
}: TruthDashboardProps) {
    const bench = useBenchDashboard();
    const selectedIds = bench.selectedPluginIds ?? [];
    const targets = (bench.targets ?? {}) as TargetMap;
    const selected = plugins.filter((plugin) => selectedIds.includes(plugin.id));
    // Match the registry's default-once behavior for the first loaded model,
    // while respecting an explicit empty selection from Truth settings.
    const activePlugins =
        selected.length > 0
            ? selected
            : !bench.modelSelectionTouched && plugins.length > 0
              ? plugins.slice(0, 1)
              : [];

    const resolvedSuite = suite ?? TRUTH_SUITE;
    const activeTasks = tasks ?? resolvedSuite.tasks ?? TRUTH_TASKS;
    const catalog = React.useMemo(
        () => buildTruthCatalog(activeTasks as readonly TruthTaskInput[], resolvedSuite),
        [activeTasks, resolvedSuite],
    );
    // Each run retains its own catalog so a prop update cannot re-map late
    // results into a different injected subset before the reset effect runs.
    const runCatalogRef = React.useRef(catalog);

    const runnerRef = React.useRef<TruthSuiteRunner | null>(null);
    if (runnerRef.current === null) runnerRef.current = new TruthSuiteRunner();
    const runner = runnerRef.current;
    const mountedRef = React.useRef(true);
    const activeTasksRef = React.useRef<Map<string, string>>(new Map());
    const activityRef = React.useRef(0);
    const runSequenceRef = React.useRef(0);
    const finishedModelsRef = React.useRef<Set<string>>(new Set());
    const completedTaskIdsRef = React.useRef<Map<string, Set<string>>>(new Map());

    const [modelStates, setModelStates] = React.useState<Record<string, TruthModelState>>({});
    const [runStatus, setRunStatus] = React.useState<TruthRunnerStatus>('idle');
    const [generationSettings, setGenerationSettings] = React.useState<TruthGenerationSettings>(() => ({
        ...TRUTH_DEFAULT_GENERATION_SETTINGS,
    }));
    const [settingsOpen, setSettingsOpen] = React.useState(false);
    const [resultSelection, setResultSelection] = React.useState<{ modelId: string; taskId: string } | null>(null);

    // A selection or injected-catalog change starts a fresh view: an in-flight
    // run is cancelled, and settled rows cannot be relabelled for another fleet.
    const selectionSignature = activePlugins
        .map((plugin) => plugin.id)
        .sort()
        .join('\u0000');
    const catalogSignature = activeTasks
        .map((task) => `${String(task.id)}\u0001${task.category}\u0001${task.title}\u0001${task.prompt}`)
        .join('\u0000');
    const previousSelectionSignature = React.useRef(selectionSignature);
    const previousCatalogSignature = React.useRef(catalogSignature);
    React.useEffect(() => {
        if (
            previousSelectionSignature.current === selectionSignature &&
            previousCatalogSignature.current === catalogSignature
        ) {
            return;
        }
        previousSelectionSignature.current = selectionSignature;
        previousCatalogSignature.current = catalogSignature;
        runSequenceRef.current += 1;
        finishedModelsRef.current.clear();
        completedTaskIdsRef.current.clear();
        if (runner.isRunning) runner.stop();
        activeTasksRef.current.clear();
        activityRef.current = 0;
        setModelStates({});
        setRunStatus('idle');
        setResultSelection(null);
    }, [runner, selectionSignature, catalogSignature]);

    React.useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            runSequenceRef.current += 1;
            // Stop also invalidates late provider promises on unmount.
            runner.stop();
        };
    }, [runner]);

    const updateModel = React.useCallback(
        (modelId: string, update: (previous: TruthModelState) => TruthModelState) => {
            if (!mountedRef.current) return;
            setModelStates((current) => {
                const previous = current[modelId] ?? emptyModelState();
                return { ...current, [modelId]: update(previous) };
            });
        },
        [],
    );

    const startRun = () => {
        if (
            runner.isRunning ||
            activePlugins.length === 0 ||
            activeTasks.length === 0 ||
            !pluginsDone ||
            activePlugins.some((plugin) => !plugin.createProvider)
        ) {
            return;
        }
        const runSequence = ++runSequenceRef.current;
        runCatalogRef.current = catalog;
        const isCurrentRun = () => mountedRef.current && runSequenceRef.current === runSequence;
        const runModels: TruthRunnerModel[] = activePlugins.flatMap((plugin) => {
            const provider = providerForPlugin(plugin, targets);
            if (!provider) return [];
            return [
                {
                    id: plugin.id,
                    label: pluginBinding(plugin)?.label ?? plugin.name,
                    provider,
                },
            ];
        });
        if (runModels.length === 0) return;

        const callbacks: DashboardRunnerCallbacks = {
            onRunStart: (models: readonly TruthRunnerModel[]) => {
                if (!isCurrentRun()) return;
                const initial = Object.create(null) as Record<string, TruthModelState>;
                for (const model of models) initial[model.id] = emptyModelState('running');
                activeTasksRef.current.clear();
                activityRef.current = 0;
                finishedModelsRef.current.clear();
                completedTaskIdsRef.current.clear();
                setModelStates(initial);
                setResultSelection(null);
            },
            onModelStart: (modelId: string) => {
                if (!isCurrentRun()) return;
                finishedModelsRef.current.delete(modelId);
                completedTaskIdsRef.current.set(modelId, new Set());
                // The runner starts each model independently; do not let one
                // model's completion change another model's elapsed state.
                updateModel(modelId, () => emptyModelState('running'));
            },
            onModelComplete: (modelId: string, elapsedMs: number) => {
                if (!isCurrentRun()) return;
                // A model is normally complete only after its final result is
                // stored. Stop/error also emits this callback, so the completed
                // ID set distinguishes those cases for status UI.
                const completedAll =
                    (completedTaskIdsRef.current.get(modelId)?.size ?? 0) >=
                    runCatalogRef.current.tasks.length;
                if (completedAll) finishedModelsRef.current.add(modelId);
                else finishedModelsRef.current.delete(modelId);
                updateModel(modelId, (previous) => {
                    return {
                        ...previous,
                        elapsedMs: finiteDuration(elapsedMs) ?? previous.elapsedMs,
                        elapsedIsFinal: true,
                        modelStatus: completedAll ? ('complete' as const) : ('running' as const),
                        activeTaskId: undefined,
                        currentTokens: 0,
                        currentTokenSource: 'estimate',
                    };
                });
            },
            onTaskStart: (modelId: string, taskId: string | number) => {
                if (!isCurrentRun()) return;
                const id = String(taskId);
                activeTasksRef.current.set(modelId, id);
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => ({
                    ...previous,
                    activeTaskId: id,
                    lastTaskId: id,
                    lastActivity: activity,
                    currentTokens: 0,
                    currentTokenSource: 'estimate',
                    modelStatus: 'running',
                    streamed: { ...previous.streamed, [id]: '' },
                }));
            },
            onProgress: (modelId: string, taskId: string | number, streamedOutput: string, tokens: number) => {
                if (!isCurrentRun()) return;
                const id = String(taskId);
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => ({
                    ...previous,
                    activeTaskId: id,
                    lastTaskId: id,
                    lastActivity: activity,
                    currentTokens: tokens,
                    currentTokenSource: 'estimate',
                    modelStatus: 'running',
                    streamed: { ...previous.streamed, [id]: streamedOutput },
                }));
            },
            onTaskComplete: (modelId: string, result: TruthTaskResult) => {
                if (!isCurrentRun()) return;
                const taskId = String(result.taskId);
                activeTasksRef.current.delete(modelId);
                const completedIds = completedTaskIdsRef.current.get(modelId) ?? new Set<string>();
                completedIds.add(taskId);
                completedTaskIdsRef.current.set(modelId, completedIds);
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => {
                    const results = { ...previous.results, [taskId]: result };
                    const timing = timingForResults(results, runCatalogRef.current);
                    return {
                        ...previous,
                        results,
                        categoryElapsedMs: timing.categoryElapsedMs,
                        elapsedMs: previous.elapsedIsFinal ? previous.elapsedMs : timing.recordedElapsedMs,
                        recent: [...previous.recent, result.state].slice(-7),
                        activeTaskId: undefined,
                        lastTaskId: taskId,
                        lastActivity: activity,
                        currentTokens: 0,
                        currentTokenSource: 'estimate',
                        lastQuestionTokens: result.completionTokens,
                        lastQuestionDurationMs: finiteDuration(result.durationMs),
                        lastQuestionTokenSource: result.tokenSource,
                        streamed: { ...previous.streamed, [taskId]: result.response },
                    };
                });
            },
            onTaskStop: (modelId: string, taskId: string | number) => {
                if (!isCurrentRun()) return;
                const id = String(taskId);
                activeTasksRef.current.delete(modelId);
                completedTaskIdsRef.current.get(modelId)?.delete(id);
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => {
                    const results = { ...previous.results };
                    const streamed = { ...previous.streamed };
                    delete results[id];
                    delete streamed[id];
                    const timing = timingForResults(results, runCatalogRef.current);
                    return {
                        ...previous,
                        results,
                        streamed,
                        categoryElapsedMs: timing.categoryElapsedMs,
                        elapsedMs: previous.elapsedIsFinal ? previous.elapsedMs : timing.recordedElapsedMs,
                        activeTaskId: undefined,
                        lastTaskId: id,
                        lastActivity: activity,
                        currentTokens: 0,
                        currentTokenSource: 'estimate',
                    };
                });
            },
            onStatusChange: (status: TruthRunnerStatus) => {
                if (!isCurrentRun()) return;
                setRunStatus(status);
                if (status !== 'running') activeTasksRef.current.clear();
                if (status === 'running') return;
                // The overall status changes only after every model queue has
                // settled. A model that finished earlier keeps its own Complete
                // status and runner-measured wall elapsed value.
                setModelStates((current) => {
                    const next = Object.create(null) as Record<string, TruthModelState>;
                    for (const [modelId, previous] of Object.entries(current)) {
                        const timing = timingForResults(previous.results, runCatalogRef.current);
                        const finished = status === 'complete' || finishedModelsRef.current.has(modelId);
                        if (status === 'complete') finishedModelsRef.current.add(modelId);
                        next[modelId] = {
                            ...previous,
                            // Stop/error completes every model in the runner;
                            // retain Complete only for models that finished all
                            // their questions before that overall transition.
                            modelStatus: finished ? ('complete' as const) : status,
                            activeTaskId: undefined,
                            currentTokens: 0,
                            elapsedMs: previous.elapsedIsFinal ? previous.elapsedMs : timing.recordedElapsedMs,
                            categoryElapsedMs: timing.categoryElapsedMs,
                        };
                    }
                    return next;
                });
            },
        };

        void runner
            .run({ models: runModels, tasks: activeTasks, settings: generationSettings, callbacks, maxTurns, maxToolCalls, signal })
            .catch(() => {
                if (!isCurrentRun()) return;
                setRunStatus('error');
                setModelStates((current) =>
                    Object.fromEntries(
                        Object.entries(current).map(([modelId, state]) => [
                            modelId,
                            {
                                ...state,
                                modelStatus: finishedModelsRef.current.has(modelId) ? ('complete' as const) : ('error' as const),
                                activeTaskId: undefined,
                            },
                        ]),
                    ),
                );
            });
    };

    const stopRun = () => {
        runner.stop();
        // Ignore any provider callback that settles after the synchronous Stop
        // notifications have updated the stopped view.
        runSequenceRef.current += 1;
    };
    const toggleModel = (modelId: string) => {
        const current = activePlugins.map((plugin) => plugin.id);
        const next = current.includes(modelId)
            ? current.filter((id) => id !== modelId)
            : [...current, modelId];
        bench.setPluginSelection(next);
    };
    const changeEndpoint = (modelId: string, endpoint: string) => {
        const plugin = plugins.find((entry) => entry.id === modelId);
        if (!plugin) return;
        bench.setTarget(modelId, pluginModel(plugin, targets), endpoint);
    };

    const boardModels: TruthModelView[] = activePlugins.map((plugin, index) => {
        const state = modelStates[plugin.id] ?? emptyModelState();
        // Build cells directly from loaded tasks and stable string IDs using a
        // dynamic task-ID map; numeric task lookup is not involved.
        const cells = Object.create(null) as Record<string, TruthCellState>;
        for (const task of catalog.tasks) cells[task.id] = 'pending';
        for (const result of Object.values(state.results)) {
            const taskId = String(result.taskId);
            if (cells[taskId] !== undefined) cells[taskId] = result.state;
        }
        if (state.activeTaskId !== undefined && cells[state.activeTaskId] !== undefined) {
            cells[state.activeTaskId] = 'running';
        }

        let cumulative = 0;
        let hasEstimate = false;
        for (const result of Object.values(state.results)) {
            if (result.completionTokens !== undefined) {
                cumulative += result.completionTokens;
                if (result.tokenSource === 'estimate') hasEstimate = true;
            }
        }
        const active = state.activeTaskId;
        if (active !== undefined && state.currentTokens > 0 && state.currentTokenSource === 'estimate') {
            cumulative += state.currentTokens;
            hasEstimate = true;
        }
        const activeOrdinal = active === undefined ? undefined : catalog.taskIndex.get(active);
        const statusLabel =
            active !== undefined
                ? activeOrdinal !== undefined
                    ? `Generating question ${activeOrdinal + 1}`
                    : 'Generating question'
                : state.modelStatus === 'complete'
                  ? 'Complete'
                  : state.modelStatus === 'stopped'
                    ? 'Stopped'
                    : state.modelStatus === 'error'
                      ? 'Error'
                      : runStatus === 'running'
                        ? 'Queued'
                        : runStatus === 'complete'
                          ? 'Complete'
                          : runStatus === 'stopped'
                            ? 'Stopped'
                            : runStatus === 'error'
                              ? 'Error'
                              : undefined;
        return {
            id: plugin.id,
            label: pluginBinding(plugin)?.label ?? plugin.name,
            activeTaskId: state.activeTaskId,
            lastTaskId: state.lastTaskId,
            lastActivity: state.lastActivity,
            elapsedMs: state.elapsedMs,
            elapsedIsFinal: state.elapsedIsFinal,
            categoryElapsedMs: state.categoryElapsedMs,
            taskElapsedMs: Object.fromEntries(
                Object.values(state.results).map((result) => [String(result.taskId), result.durationMs]),
            ),
            modelStatus: state.modelStatus,
            accentColor: MODEL_ACCENTS[index % MODEL_ACCENTS.length],
            cells,
            recentResults: state.recent,
            cumulativeCompletionTokens: cumulative,
            currentQuestionTokens: active === undefined ? state.lastQuestionTokens : state.currentTokens,
            currentQuestionDurationMs: active === undefined ? state.lastQuestionDurationMs : undefined,
            tokenEstimate: hasEstimate,
            currentTokenEstimate:
                active === undefined
                    ? state.lastQuestionTokenSource === 'estimate'
                    : state.currentTokens > 0 && state.currentTokenSource === 'estimate',
            currentQuestionStatus: statusLabel,
        };
    });

    // An explicitly empty fleet is always idle, even during the same render in
    // which the selection store notifies subscribers.
    const visibleRunStatus: TruthRunnerStatus = activePlugins.length === 0 ? 'idle' : runStatus;
    const demoFleet = activePlugins.some((plugin) => plugin.demo === true);
    const suiteName = resolvedSuite.name?.trim() || AGENTIC_BENCHMARK_NAME;
    const categoryNoun = catalog.categories.length === 1 ? 'category' : 'categories';
    const questionNoun = catalog.tasks.length === 1 ? 'question' : 'questions';
    const suiteSummary = `Discovered plugin suite · ${catalog.tasks.length} ${questionNoun} · ${catalog.categories.length} ${categoryNoun}`;
    const boardSubtitle = demoFleet
        ? `DEMO FLEET · synthetic offline providers · ${suiteSummary}`
        : suiteSummary;
    const missingProvider = activePlugins.some((plugin) => !plugin.createProvider);
    const runDisabled = activePlugins.length === 0 || activeTasks.length === 0 || !pluginsDone || missingProvider;
    const runDisabledReason = activeTasks.length === 0
        ? 'No questions were discovered in this suite.'
        : !pluginsDone
          ? 'Loading the provider model catalog…'
          : activePlugins.length === 0
            ? 'Select at least one loaded model in Settings.'
            : missingProvider
              ? 'Every selected model needs a provider binding.'
              : 'No provider binding is available.';

    const settingsModels: TruthSettingsModel[] = plugins.map((plugin) => ({
        id: plugin.id,
        label: pluginBinding(plugin)?.label ?? plugin.name,
        endpoint: pluginEndpoint(plugin, targets),
        selected: activePlugins.some((selectedPlugin) => selectedPlugin.id === plugin.id),
        endpointNote: 'OpenAI-compatible base URL used for the next completion request.',
    }));

    const selectedPlugin = resultSelection
        ? plugins.find((plugin) => plugin.id === resultSelection.modelId)
        : undefined;
    const selectedTask = resultSelection
        ? activeTasks.find((task) => String(task.id) === resultSelection.taskId)
        : undefined;
    const selectedModelState = resultSelection ? modelStates[resultSelection.modelId] : undefined;
    const selectedResult = resultSelection
        ? selectedModelState?.results[resultSelection.taskId]
        : undefined;
    const selectedState: TruthCellState = selectedResult?.state ??
        (selectedModelState?.activeTaskId === resultSelection?.taskId ? 'running' : 'pending');

    return (
        <>
            <TruthBoard
                tasks={catalog.tasks}
                suite={resolvedSuite}
                catalog={catalog}
                models={boardModels}
                subtitle={boardSubtitle}
                runStatus={visibleRunStatus}
                runDisabled={runDisabled}
                runDisabledReason={runDisabledReason}
                onRun={startRun}
                onStop={stopRun}
                onSettings={() => setSettingsOpen(true)}
                onSelectResult={(selection) =>
                    setResultSelection({ modelId: selection.modelId, taskId: selection.taskId })
                }
            />
            {settingsOpen ? (
                <TruthSettingsDialog
                    models={settingsModels}
                    settings={generationSettings}
                    onClose={() => setSettingsOpen(false)}
                    onToggleModel={toggleModel}
                    onEndpointChange={changeEndpoint}
                    providerUrl={providerUrl}
                    providerError={providerError}
                    providerLoading={providerLoading}
                    onProviderUrlChange={onProviderUrlChange}
                    onLoadModels={onLoadModels}
                    suiteName={suiteName}
                    suiteDescription={
                        resolvedSuite.provenance?.trim() ||
                        `Injected plugin categories: ${catalog.categories.map((category) => category.title).join(', ') || 'none'}.`
                    }
                    questionCount={catalog.tasks.length}
                    categoryCount={catalog.categories.length}
                    onApply={(settings) => {
                        setGenerationSettings(settings);
                        setSettingsOpen(false);
                    }}
                />
            ) : null}
            {resultSelection && selectedPlugin && selectedTask ? (
                <TruthResultDialog
                    task={selectedTask}
                    modelId={resultSelection.modelId}
                    modelLabel={pluginBinding(selectedPlugin)?.label ?? selectedPlugin.name}
                    suite={resolvedSuite}
                    state={selectedState}
                    result={selectedResult}
                    streamedOutput={selectedModelState?.streamed[String(selectedTask.id)]}
                    onClose={() => setResultSelection(null)}
                />
            ) : null}
        </>
    );
}
