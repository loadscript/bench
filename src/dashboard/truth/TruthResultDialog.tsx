// dashboard/truth/TruthResultDialog.tsx — accessible task/result inspection.
import React from 'react';
import { isNumber, isString } from '@presource/core';
import { styledComponent } from '@presource/react';
import type { TruthSuiteMetadata, TruthTask } from '../../truth/types';
import type { TruthTaskResult } from '../../truth/runner';
import type { TruthCellState } from './types';
import { TruthModal } from './TruthModal';
import { formatElapsedMs } from './format';
import { serializeTruthAudit } from './audit';

const Body = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    minWidth: 0,
});
const Meta = styledComponent('div', {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    color: '#9fb0b8',
    fontSize: 11,
    lineHeight: 1.45,
});
const MetaItem = styledComponent('span', {
    padding: '4px 7px',
    border: '1px solid #2d3b42',
    borderRadius: 5,
    background: '#0d1419',
});
const AuditActions = styledComponent('div', {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    minWidth: 0,
});
const CopyAuditButton = styledComponent('button', {
    appearance: 'none',
    padding: '7px 11px',
    border: '1px solid #4d716d',
    borderRadius: 7,
    background: '#173b38',
    color: '#b8f5e8',
    fontFamily: 'inherit',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
}) as unknown as React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>>;
const CopyStatus = styledComponent('span', {
    color: '#a9bbc2',
    fontSize: 12,
    lineHeight: 1.45,
    overflowWrap: 'anywhere',
});
const Section = styledComponent('section', {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    minWidth: 0,
});
const Label = styledComponent('h3', {
    margin: 0,
    color: '#c8d7dc',
    fontSize: 11,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
});
const Prompt = styledComponent('pre', {
    margin: 0,
    padding: 12,
    maxHeight: 240,
    overflow: 'auto',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    border: '1px solid #2b383f',
    borderRadius: 8,
    background: '#0d1419',
    color: '#d9e5e8',
    fontFamily: "'SFMono-Regular', Consolas, monospace",
    fontSize: 11,
    lineHeight: 1.55,
});
const Output = styledComponent('pre', {
    margin: 0,
    padding: 12,
    maxHeight: 300,
    overflow: 'auto',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    border: '1px solid #2b383f',
    borderRadius: 8,
    background: '#0d1419',
    color: '#e6f0f2',
    fontFamily: "'SFMono-Regular', Consolas, monospace",
    fontSize: 11,
    lineHeight: 1.55,
});
const Detail = styledComponent('p', {
    margin: 0,
    color: '#a9bbc2',
    fontSize: 12,
    lineHeight: 1.5,
    overflowWrap: 'anywhere',
});
const TranscriptList = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    minWidth: 0,
});
const TranscriptTurn = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    minWidth: 0,
    padding: 10,
    border: '1px solid #26363d',
    borderRadius: 7,
    background: '#0d1419',
});
const TranscriptRole = styledComponent('span', {
    color: '#5eead4',
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
});
const ToolList = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    minWidth: 0,
});
const ToolEvent = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    minWidth: 0,
    padding: 10,
    border: '1px solid #3b3542',
    borderRadius: 7,
    background: '#151119',
});
const ToolName = styledComponent('span', {
    color: '#c4b5fd',
    fontSize: 11,
    fontWeight: 700,
    overflowWrap: 'anywhere',
});

const stateLabels: Record<TruthCellState, string> = {
    pending: 'Pending',
    running: 'Running',
    correct: 'Correct',
    incorrect: 'Incorrect',
    limit: 'Limit hit',
    error: 'Execution error',
};

type UnknownRecord = Record<string, unknown>;
interface TranscriptTurnView {
    role: string;
    content: string;
    name?: string;
}
interface ToolEventView {
    name: string;
    turn?: number;
    input?: string;
    output?: string;
    status?: string;
    error?: string;
    durationMs?: number;
}

const asRecord = (value: unknown): UnknownRecord | undefined =>
    typeof value === 'object' && value !== null ? (value as UnknownRecord) : undefined;
const text = (value: unknown): string | undefined =>
    isString(value) && value.trim().length > 0 ? value.trim() : undefined;
const finite = (value: unknown): number | undefined =>
    isNumber(value) && Number.isFinite(value) ? Math.max(0, value) : undefined;

// Transcript and trace payloads are rendered as React text, never HTML. Object
// payloads use JSON solely as a readable diagnostic representation.
const payloadText = (value: unknown): string | undefined => {
    if (value === undefined) return undefined;
    if (value === null) return 'null';
    if (isString(value)) return value;
    try {
        return JSON.stringify(value) ?? String(value);
    } catch {
        return String(value);
    }
};

const roleLabel = (role: string, name?: string): string => {
    const normalized = role.toLowerCase();
    if (normalized === 'tool') return `Tool${name ? ` · ${name}` : ''}`;
    if (normalized === 'user') return 'User';
    if (normalized === 'assistant') return 'Assistant';
    if (normalized === 'system') return 'System';
    return role.charAt(0).toUpperCase() + role.slice(1);
};

/** Read optional multi-turn metadata without requiring one-shot results to change. */
const transcriptFor = (result: TruthTaskResult | undefined): TranscriptTurnView[] => {
    const record = asRecord(result);
    const raw = record?.transcript;
    const list = Array.isArray(raw)
        ? raw
        : Array.isArray(asRecord(raw)?.messages)
          ? (asRecord(raw)?.messages as unknown[])
          : [];
    const turns = Array.isArray(record?.turns) ? (record.turns as unknown[]) : [];
    // Some adapters retain only turn records. Use their normal assistant
    // responses as a graceful transcript fallback, never as chain-of-thought.
    const source = list.length > 0 ? list : turns;
    return source.flatMap((value): TranscriptTurnView[] => {
        const entry = asRecord(value);
        if (!entry) return [];
        const role = text(entry.role) ?? 'assistant';
        const content =
            payloadText(entry.content) ??
            payloadText(entry.response) ??
            payloadText(entry.text) ??
            payloadText(entry.message) ??
            payloadText(entry.output);
        const name = text(entry.name) ?? text(entry.toolName);
        if (content === undefined && !name) return [];
        return [{ role, content: content ?? '', ...(name ? { name } : {}) }];
    });
};

/** Normalize simulated tool calls/traces while ignoring unknown trace fields. */
const toolEventsFor = (result: TruthTaskResult | undefined): ToolEventView[] => {
    const record = asRecord(result);
    const rawCalls = record?.toolCalls;
    const rawTrace = record?.trace ?? record?.toolTrace;
    const traceRecord = asRecord(rawTrace);
    // toolCalls and toolTrace are aliases emitted together by the runner;
    // prefer one shape instead of rendering every simulated event twice.
    const callList = Array.isArray(rawCalls) && rawCalls.length > 0 ? rawCalls : [];
    const traceList = callList.length === 0 && Array.isArray(rawTrace) ? rawTrace : [];
    const eventList =
        callList.length === 0 && traceList.length === 0 && Array.isArray(traceRecord?.events)
            ? (traceRecord.events as unknown[])
            : [];
    const lists = [callList, traceList, eventList];
    if (callList.length === 0 && traceList.length === 0 && eventList.length === 0) {
        const turns = Array.isArray(record?.turns) ? (record.turns as unknown[]) : [];
        lists.push(
            turns.flatMap((value) => {
                const entry = asRecord(value);
                const name = text(entry?.toolName);
                if (!name) return [];
                return [{
                    name,
                    turn: finite(entry?.turn),
                    output: payloadText(entry?.response),
                    durationMs: finite(entry?.durationMs),
                }];
            }),
        );
    }
    return lists.flatMap((list) =>
        list.flatMap((value): ToolEventView[] => {
            const entry = asRecord(value);
            if (!entry) return [];
            const functionRecord = asRecord(entry.function);
            const name =
                text(entry.name) ??
                text(entry.toolName) ??
                text(entry.tool) ??
                text(functionRecord?.name) ??
                'Tool';
            const input = payloadText(entry.arguments ?? entry.args ?? entry.input ?? entry.parameters);
            const output = payloadText(entry.result ?? entry.output ?? entry.content);
            const status = text(entry.status) ?? text(entry.state);
            const error = text(entry.error);
            const turn = finite(entry.turn);
            const durationMs = finite(entry.durationMs);
            if (input === undefined && output === undefined && !text(entry.name) && !text(entry.toolName) && !text(entry.tool)) {
                return [];
            }
            return [{
                name,
                ...(turn !== undefined ? { turn } : {}),
                ...(input !== undefined ? { input } : {}),
                ...(output !== undefined ? { output } : {}),
                ...(status ? { status } : {}),
                ...(error ? { error } : {}),
                ...(durationMs !== undefined ? { durationMs } : {}),
            }];
        }),
    );
};

/** Expose optional per-turn timings without confusing them with question wall time. */
const turnDurationsFor = (result: TruthTaskResult | undefined): Array<{ turn: number; durationMs: number }> => {
    const record = asRecord(result);
    const rawDurations = record?.turnDurationsMs;
    if (Array.isArray(rawDurations) && rawDurations.length > 0) {
        return rawDurations.flatMap((value, index): Array<{ turn: number; durationMs: number }> => {
            const durationMs = finite(value);
            return durationMs === undefined ? [] : [{ turn: index + 1, durationMs }];
        });
    }
    const turns = Array.isArray(record?.turns) ? (record.turns as unknown[]) : [];
    return turns.flatMap((value, index): Array<{ turn: number; durationMs: number }> => {
        const entry = asRecord(value);
        const durationMs = finite(entry?.durationMs);
        if (durationMs === undefined) return [];
        return [{ turn: finite(entry?.turn) ?? index + 1, durationMs }];
    });
};

export interface TruthResultDialogProps {
    task: TruthTask;
    modelLabel: string;
    /** Selected plugin ID; the completed result remains the fallback source. */
    modelId?: string;
    state: TruthCellState;
    result?: TruthTaskResult;
    /** Dynamic metadata used to locate the selected task's source plugin. */
    suite?: TruthSuiteMetadata;
    streamedOutput?: string;
    onClose: () => void;
}

/** Shows the exact local prompt and the latest provider/grader record. */
export function TruthResultDialog({
    task,
    modelLabel,
    modelId,
    state,
    result,
    suite,
    streamedOutput,
    onClose,
}: TruthResultDialogProps) {
    const [copyStatus, setCopyStatus] = React.useState<'idle' | 'copied' | 'error'>('idle');
    const copyOperationRef = React.useRef(0);

    // A reused dialog must not carry copied/error feedback into another cell.
    React.useEffect(() => {
        copyOperationRef.current += 1;
        setCopyStatus('idle');
        return () => {
            copyOperationRef.current += 1;
        };
    }, [task.id, modelId, result]);

    const copyAudit = async () => {
        if (!result) {
            setCopyStatus('error');
            return;
        }
        const operation = ++copyOperationRef.current;
        setCopyStatus('idle');
        try {
            // Serialize the selected source task/result, never truncated DOM text.
            const auditJson = serializeTruthAudit({ task, modelId, modelLabel, state, result, suite });
            const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
            if (!clipboard || typeof clipboard.writeText !== 'function') {
                throw new Error('Clipboard API is unavailable.');
            }
            await clipboard.writeText(auditJson);
            if (copyOperationRef.current === operation) setCopyStatus('copied');
        } catch {
            // Clipboard denial keeps the dialog open and never claims success.
            if (copyOperationRef.current === operation) setCopyStatus('error');
        }
    };

    const output = result?.response ?? streamedOutput ?? '';
    const completionTokens = result?.completionTokens;
    const tokenLabel =
        completionTokens === undefined
            ? 'Completion tokens: —'
            : `Completion tokens: ${completionTokens} (${result?.tokenSource === 'estimate' ? 'streamed estimate' : 'provider usage'})`;
    const resultRecord = asRecord(result);
    const gradeDetail = text(resultRecord?.gradeDetail) ?? text(resultRecord?.gradingDetail);
    const transcript = transcriptFor(result);
    const toolEvents = toolEventsFor(result);
    const turnDurations = turnDurationsFor(result);
    // Tool messages are already represented by the structured trace when both
    // shapes are present; avoid rendering the same turn twice.
    const visibleTranscript = toolEvents.length > 0
        ? transcript.filter((entry) => {
              const role = entry.role.toLowerCase();
              const serializedToolResult = role === 'user' && entry.content.trim().startsWith('{"tool"');
              return role !== 'tool' && !serializedToolResult;
          })
        : transcript;
    // One-shot results now retain their two-message grading transcript. Keep
    // the established prompt + Output presentation instead of duplicating it
    // as a Transcript section; multi-turn histories remain fully visible.
    const oneShotTranscript =
        visibleTranscript.length === 2 &&
        visibleTranscript[0]?.role.toLowerCase() === 'user' &&
        visibleTranscript[1]?.role.toLowerCase() === 'assistant' &&
        (result?.turns?.length ?? 0) === 0;
    // Avoid printing the same final assistant turn twice when a transcript is
    // available; one-shot and partial outputs still get their own section.
    const showStandaloneOutput =
        visibleTranscript.length === 0 ||
        oneShotTranscript ||
        !visibleTranscript.some((entry) => entry.role.toLowerCase() === 'assistant' && entry.content === output);

    return (
        <TruthModal
            title={`Question #${task.id} · ${task.title}`}
            titleId="truth-result-title"
            onClose={onClose}
            testId="truth-result-dialog"
        >
            <Body>
                <Meta>
                    <MetaItem>{modelLabel}</MetaItem>
                    <MetaItem>{stateLabels[state]}</MetaItem>
                </Meta>

                <AuditActions>
                    <CopyAuditButton
                        type="button"
                        data-testid="truth-copy-audit"
                        disabled={!result}
                        title={result ? undefined : 'Complete a question to copy its audit JSON.'}
                        onClick={() => void copyAudit()}
                    >
                        Copy audit JSON
                    </CopyAuditButton>
                    {copyStatus !== 'idle' ? (
                        <CopyStatus
                            role={copyStatus === 'error' ? 'alert' : 'status'}
                            data-testid="truth-copy-status"
                        >
                            {copyStatus === 'copied' ? 'Copied' : 'Copy failed'}
                        </CopyStatus>
                    ) : null}
                </AuditActions>

                <Section>
                    <Label>Prompt</Label>
                    <Prompt data-testid="truth-prompt">{task.prompt}</Prompt>
                </Section>

                {showStandaloneOutput ? (
                    <Section>
                        <Label>Output</Label>
                        {output.length > 0 ? <Output data-testid="truth-output">{output}</Output> : <Detail>No output yet.</Detail>}
                    </Section>
                ) : null}

                {visibleTranscript.length > 0 && !oneShotTranscript ? (
                    <Section aria-label="Transcript">
                        <Label>Transcript</Label>
                        <TranscriptList data-testid="truth-transcript">
                            {visibleTranscript.map((entry, index) => (
                                <TranscriptTurn key={`transcript-${index}`} data-role={entry.role}>
                                    <TranscriptRole>{roleLabel(entry.role, entry.name)}</TranscriptRole>
                                    <Output>{entry.content}</Output>
                                </TranscriptTurn>
                            ))}
                        </TranscriptList>
                    </Section>
                ) : null}

                {toolEvents.length > 0 ? (
                    <Section aria-label="Tool events">
                        <Label>Tool events</Label>
                        <ToolList data-testid="truth-tool-trace">
                            {toolEvents.map((event, index) => (
                                <ToolEvent key={`tool-${index}`} data-tool={event.name}>
                                    <ToolName>{event.name}</ToolName>
                                    {event.turn !== undefined ? <Detail>{`Turn: ${event.turn}`}</Detail> : null}
                                    {event.status ? <Detail>{`Status: ${event.status}`}</Detail> : null}
                                    {event.error ? <Detail>{`Error: ${event.error}`}</Detail> : null}
                                    {event.input !== undefined ? <Detail>{`Input: ${event.input}`}</Detail> : null}
                                    {event.output !== undefined ? <Output>{event.output}</Output> : null}
                                    {event.durationMs !== undefined ? <Detail>{`Duration: ${event.durationMs} ms`}</Detail> : null}
                                </ToolEvent>
                            ))}
                        </ToolList>
                    </Section>
                ) : null}

                {turnDurations.length > 0 ? (
                    <Section aria-label="Turn durations" data-testid="truth-turn-durations">
                        <Label>Turn durations</Label>
                        {turnDurations.map((turn) => (
                            <Detail key={`turn-duration-${turn.turn}`}>
                                {`Turn ${turn.turn}: ${turn.durationMs} ms`}
                            </Detail>
                        ))}
                    </Section>
                ) : null}

                {result?.reasoning ? (
                    <Section>
                        <Label>Reasoning</Label>
                        <Output>{result.reasoning}</Output>
                    </Section>
                ) : null}

                <Section>
                    <Label>Grade and execution detail</Label>
                    <Detail>{gradeDetail ?? 'No grader result yet.'}</Detail>
                    <Detail>{tokenLabel}</Detail>
                    {result?.finishReason ? <Detail>{`Finish reason: ${result.finishReason}`}</Detail> : null}
                    {result?.error ? <Detail>{`Error: ${result.error}`}</Detail> : null}
                    <Detail
                        data-testid="truth-result-duration"
                        data-duration-ms={result?.durationMs}
                        title={result ? `Question duration: ${result.durationMs} ms` : undefined}
                    >
                        {result ? `Duration: ${formatElapsedMs(result.durationMs)}` : 'Duration: —'}
                    </Detail>
                </Section>
            </Body>
        </TruthModal>
    );
}
