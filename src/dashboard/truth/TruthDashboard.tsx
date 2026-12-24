// dashboard/truth/TruthDashboard.tsx — live integration of the local suite,
// dynamically loaded model plugins, and the presentational TruthBoard.
import React from 'react';
import { createHttpProvider, DEFAULT_PROVIDER_URL, type BenchProvider } from '../../core';
import {
    TRUTH_DEFAULT_GENERATION_SETTINGS,
    TruthSuiteRunner,
    type TruthGenerationSettings,
    type TruthRunnerModel,
    type TruthRunnerStatus,
    type TruthTaskResult,
    type TruthTokenSource
} from '../../truth/runner';
import { TRUTH_TASKS } from '../../truth/tasks';
import type { TruthTask } from '../../truth/types';
import { useBenchDashboard } from '../context';
import type { BenchPlugin } from '../framework';
import { headerOrdinalForModels, TruthBoard } from './TruthBoard';
import { TruthResultDialog } from './TruthResultDialog';
import { TruthSettingsDialog, type TruthSettingsModel } from './TruthSettingsDialog';
import type { TruthCellState, TruthModelView } from './types';

const MODEL_ACCENTS = ['#5eead4', '#93c5fd', '#c4b5fd'] as const;
const SUITE_SUBTITLE =
    'Original generated 200-task suite · Quick = 1 attempt · not official Truth 200 · not score-comparable to Reddit';

interface TruthModelState {
    results: Record<number, TruthTaskResult>;
    streamed: Record<number, string>;
    recent: TruthCellState[];
    activeTaskId?: number;
    lastTaskId?: number;
    lastActivity?: number;
    currentTokens: number;
    currentTokenSource: TruthTokenSource;
}

const emptyModelState = (): TruthModelState => ({
    results: {},
    streamed: {},
    recent: [],
    currentTokens: 0,
    currentTokenSource: 'estimate'
});

export interface TruthDashboardProps {
    plugins: readonly BenchPlugin[];
    pluginsDone?: boolean;
    /** Test seam; production always uses the offline TRUTH_TASKS catalog. */
    tasks?: readonly TruthTask[];
    providerUrl?: string;
    providerError?: string;
    providerLoading?: boolean;
    onProviderUrlChange?: (url: string) => void;
    onLoadModels?: () => void;
}

type TargetMap = Record<string, { model: string; endpoint: string }>;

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
    // An untouched custom/demo provider remains intact. Any endpoint/model
    // edit deliberately switches to the real HTTP transport, just like RunBar.
    return untouched
        ? plugin.createProvider()
        : createHttpProvider(targetModel, { baseUrl: targetEndpoint });
};

/** Live Truth suite host mounted by BenchDashboard's default variant. */
export function TruthDashboard({
    plugins,
    pluginsDone = true,
    tasks = TRUTH_TASKS,
    providerUrl,
    providerError,
    providerLoading,
    onProviderUrlChange,
    onLoadModels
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

    const runnerRef = React.useRef<TruthSuiteRunner | null>(null);
    if (runnerRef.current === null) runnerRef.current = new TruthSuiteRunner();
    const runner = runnerRef.current;
    const mountedRef = React.useRef(true);
    const activeTasksRef = React.useRef<Map<string, number>>(new Map());
    const activityRef = React.useRef(0);

    const [modelStates, setModelStates] = React.useState<Record<string, TruthModelState>>({});
    const [runStatus, setRunStatus] = React.useState<TruthRunnerStatus>('idle');
    const [generationSettings, setGenerationSettings] = React.useState<TruthGenerationSettings>(() => ({
        ...TRUTH_DEFAULT_GENERATION_SETTINGS
    }));
    const [settingsOpen, setSettingsOpen] = React.useState(false);
    const [resultSelection, setResultSelection] = React.useState<{ modelId: string; taskId: number } | null>(null);

    // A selection change starts a fresh view: an in-flight run is cancelled,
    // and settled rows cannot be relabelled as a Complete run for a different
    // fleet. The sorted key avoids resets when plugin load order only changes.
    const selectionSignature = activePlugins
        .map((plugin) => plugin.id)
        .sort()
        .join('\u0000');
    const previousSelectionSignature = React.useRef(selectionSignature);
    React.useEffect(() => {
        if (previousSelectionSignature.current === selectionSignature) return;
        previousSelectionSignature.current = selectionSignature;
        if (runner.isRunning) runner.stop();
        activeTasksRef.current.clear();
        setModelStates({});
        setRunStatus('idle');
        setResultSelection(null);
    }, [runner, selectionSignature]);

    React.useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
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
        []
    );

    const startRun = () => {
        if (
            runner.isRunning ||
            activePlugins.length === 0 ||
            !pluginsDone ||
            activePlugins.some((plugin) => !plugin.createProvider)
        ) {
            return;
        }
        const runModels: TruthRunnerModel[] = activePlugins.flatMap((plugin) => {
            const provider = providerForPlugin(plugin, targets);
            if (!provider) return [];
            return [
                {
                    id: plugin.id,
                    label: pluginBinding(plugin)?.label ?? plugin.name,
                    provider
                }
            ];
        });
        if (runModels.length === 0) return;

        const callbacks = {
            onRunStart: (models: readonly TruthRunnerModel[]) => {
                if (!mountedRef.current) return;
                const initial: Record<string, TruthModelState> = {};
                for (const model of models) initial[model.id] = emptyModelState();
                activeTasksRef.current.clear();
                activityRef.current = 0;
                setModelStates(initial);
                setResultSelection(null);
            },
            onTaskStart: (modelId: string, taskId: number) => {
                if (!mountedRef.current) return;
                activeTasksRef.current.set(modelId, taskId);
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => ({
                    ...previous,
                    activeTaskId: taskId,
                    lastTaskId: taskId,
                    lastActivity: activity,
                    currentTokens: 0,
                    currentTokenSource: 'estimate',
                    streamed: { ...previous.streamed, [taskId]: '' }
                }));
            },
            onProgress: (modelId: string, taskId: number, streamedOutput: string, tokens: number) => {
                if (!mountedRef.current) return;
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => ({
                    ...previous,
                    activeTaskId: taskId,
                    lastTaskId: taskId,
                    lastActivity: activity,
                    currentTokens: tokens,
                    currentTokenSource: 'estimate',
                    streamed: { ...previous.streamed, [taskId]: streamedOutput }
                }));
            },
            onTaskComplete: (modelId: string, result: TruthTaskResult) => {
                if (!mountedRef.current) return;
                activeTasksRef.current.delete(modelId);
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => ({
                    ...previous,
                    results: { ...previous.results, [result.taskId]: result },
                    recent: [...previous.recent, result.state].slice(-7),
                    activeTaskId: undefined,
                    lastTaskId: result.taskId,
                    lastActivity: activity,
                    currentTokens: 0,
                    currentTokenSource: 'estimate',
                    streamed: { ...previous.streamed, [result.taskId]: result.response }
                }));
            },
            onTaskStop: (modelId: string, taskId: number) => {
                if (!mountedRef.current) return;
                activeTasksRef.current.delete(modelId);
                const activity = ++activityRef.current;
                updateModel(modelId, (previous) => {
                    const results = { ...previous.results };
                    const streamed = { ...previous.streamed };
                    delete results[taskId];
                    delete streamed[taskId];
                    return {
                        ...previous,
                        results,
                        streamed,
                        activeTaskId: undefined,
                        lastTaskId: taskId,
                        lastActivity: activity,
                        currentTokens: 0,
                        currentTokenSource: 'estimate'
                    };
                });
            },
            onStatusChange: (status: TruthRunnerStatus) => {
                if (!mountedRef.current) return;
                setRunStatus(status);
                if (status !== 'running') activeTasksRef.current.clear();
            }
        };

        void runner
            .run({ models: runModels, tasks, settings: generationSettings, callbacks })
            .catch((error: unknown) => {
                if (!mountedRef.current) return;
                setRunStatus('error');
                // The runner normally captures task errors itself; this path
                // is reserved for an invalid/overlapping invocation.
                void error;
            });
    };

    const stopRun = () => runner.stop();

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
        const cells: TruthCellState[] = Array.from({ length: 200 }, () => 'pending');
        let cumulative = 0;
        let hasEstimate = false;
        for (const key of Object.keys(state.results)) {
            const result = state.results[Number(key)];
            if (!result) continue;
            cells[result.taskId - 1] = result.state;
            if (result.completionTokens !== undefined) {
                cumulative += result.completionTokens;
                if (result.tokenSource === 'estimate') hasEstimate = true;
            }
        }
        if (state.activeTaskId !== undefined && state.currentTokens > 0) {
            cumulative += state.currentTokens;
            hasEstimate = true;
        }
        const active = state.activeTaskId;
        const statusLabel =
            active !== undefined
                ? `Generating task ${active}`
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
            accentColor: MODEL_ACCENTS[index % MODEL_ACCENTS.length],
            cells,
            recentResults: state.recent,
            cumulativeCompletionTokens: cumulative,
            currentQuestionTokens: active === undefined ? undefined : state.currentTokens,
            tokenEstimate: hasEstimate,
            currentTokenEstimate:
                active !== undefined && state.currentTokens > 0 && state.currentTokenSource === 'estimate',
            currentQuestionStatus: statusLabel
        };
    });

    // An explicitly empty fleet is always idle, even during the same render in
    // which the selection store notifies subscribers. The effect above also
    // clears the underlying rows and cancels any obsolete run.
    const visibleRunStatus: TruthRunnerStatus = activePlugins.length === 0 ? 'idle' : runStatus;
    const headerTaskId = headerOrdinalForModels(boardModels, visibleRunStatus) ?? null;
    const activeTask = headerTaskId === null ? null : tasks.find((task) => task.id === headerTaskId) ?? null;
    const demoFleet = activePlugins.some((plugin) => plugin.demo === true);
    const boardSubtitle = demoFleet
        ? `DEMO FLEET · synthetic offline providers · ${SUITE_SUBTITLE}`
        : SUITE_SUBTITLE;
    const missingProvider = activePlugins.some((plugin) => !plugin.createProvider);
    const runDisabled = activePlugins.length === 0 || !pluginsDone || missingProvider;
    const runDisabledReason = !pluginsDone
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
        endpointNote: 'OpenAI-compatible base URL used for the next completion request.'
    }));

    const selectedPlugin = resultSelection
        ? plugins.find((plugin) => plugin.id === resultSelection.modelId)
        : undefined;
    const selectedTask = resultSelection ? tasks.find((task) => task.id === resultSelection.taskId) : undefined;
    const selectedModelState = resultSelection ? modelStates[resultSelection.modelId] : undefined;
    const selectedResult = resultSelection ? selectedModelState?.results[resultSelection.taskId] : undefined;
    const selectedState: TruthCellState = selectedResult?.state ??
        (selectedModelState?.activeTaskId === resultSelection?.taskId ? 'running' : 'pending');

    return (
        <>
            <TruthBoard
                tasks={tasks}
                models={boardModels}
                subtitle={boardSubtitle}
                currentTask={activeTask}
                currentQuestion={headerTaskId ?? 0}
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
                    onApply={(settings) => {
                        setGenerationSettings(settings);
                        setSettingsOpen(false);
                    }}
                />
            ) : null}
            {resultSelection && selectedPlugin && selectedTask ? (
                <TruthResultDialog
                    task={selectedTask}
                    modelLabel={pluginBinding(selectedPlugin)?.label ?? selectedPlugin.name}
                    state={selectedState}
                    result={selectedResult}
                    streamedOutput={selectedModelState?.streamed[selectedTask.id]}
                    onClose={() => setResultSelection(null)}
                />
            ) : null}
        </>
    );
}
