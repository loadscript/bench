// dashboard/truth/TruthResultDialog.tsx — accessible task/result inspection.
import React from 'react';
import { styledComponent } from '@presource/react';
import type { TruthTask } from '../../truth/types';
import type { TruthTaskResult } from '../../truth/runner';
import type { TruthCellState } from './types';
import { TruthModal } from './TruthModal';

const Body = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
    minWidth: 0
});

const Meta = styledComponent('div', {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 8,
    color: '#9fb0b8',
    fontSize: 11,
    lineHeight: 1.45
});

const MetaItem = styledComponent('span', {
    padding: '4px 7px',
    border: '1px solid #2d3b42',
    borderRadius: 5,
    background: '#0d1419'
});

const Section = styledComponent('section', {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    minWidth: 0
});

const Label = styledComponent('h3', {
    margin: 0,
    color: '#c8d7dc',
    fontSize: 11,
    letterSpacing: '0.06em',
    textTransform: 'uppercase'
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
    lineHeight: 1.55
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
    lineHeight: 1.55
});

const Detail = styledComponent('p', {
    margin: 0,
    color: '#a9bbc2',
    fontSize: 12,
    lineHeight: 1.5,
    overflowWrap: 'anywhere'
});

const stateLabels: Record<TruthCellState, string> = {
    pending: 'Pending',
    running: 'Running',
    correct: 'Correct',
    incorrect: 'Incorrect',
    limit: 'Limit hit',
    error: 'Execution error'
};

export interface TruthResultDialogProps {
    task: TruthTask;
    modelLabel: string;
    state: TruthCellState;
    result?: TruthTaskResult;
    streamedOutput?: string;
    onClose: () => void;
}

/** Shows the exact local prompt and the latest provider/grader record. */
export function TruthResultDialog({
    task,
    modelLabel,
    state,
    result,
    streamedOutput,
    onClose
}: TruthResultDialogProps) {
    const output = result?.response ?? streamedOutput ?? '';
    const completionTokens = result?.completionTokens;
    const tokenLabel =
        completionTokens === undefined
            ? 'Completion tokens: —'
            : `Completion tokens: ${completionTokens} (${result?.tokenSource === 'estimate' ? 'streamed estimate' : 'provider usage'})`;

    return (
        <TruthModal
            title={`Task #${task.id} · ${task.title}`}
            titleId="truth-result-title"
            onClose={onClose}
            testId="truth-result-dialog"
        >
            <Body>
                <Meta>
                    <MetaItem>{`${task.sectionLabel} / ${task.category}`}</MetaItem>
                    <MetaItem>{`${task.difficulty} difficulty`}</MetaItem>
                    <MetaItem>{modelLabel}</MetaItem>
                    <MetaItem>{stateLabels[state]}</MetaItem>
                </Meta>

                <Section>
                    <Label>Prompt</Label>
                    <Prompt>{task.prompt}</Prompt>
                </Section>

                <Section>
                    <Label>Output</Label>
                    {output.length > 0 ? <Output>{output}</Output> : <Detail>No output yet.</Detail>}
                </Section>

                {result?.reasoning ? (
                    <Section>
                        <Label>Reasoning</Label>
                        <Output>{result.reasoning}</Output>
                    </Section>
                ) : null}

                <Section>
                    <Label>Grade and execution detail</Label>
                    <Detail>{result?.gradeDetail ?? 'No grader result yet.'}</Detail>
                    <Detail>{tokenLabel}</Detail>
                    {result?.finishReason ? <Detail>{`Finish reason: ${result.finishReason}`}</Detail> : null}
                    {result?.error ? <Detail>{`Error: ${result.error}`}</Detail> : null}
                    <Detail>{result ? `Duration: ${result.durationMs} ms` : 'Duration: —'}</Detail>
                </Section>
            </Body>
        </TruthModal>
    );
}
