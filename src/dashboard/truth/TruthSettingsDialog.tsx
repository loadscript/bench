// dashboard/truth/TruthSettingsDialog.tsx — model, endpoint, and sampling controls.
import React from 'react';
import { styledComponent } from '@presource/react';
import { AGENTIC_BENCHMARK_NAME } from '../../truth/branding';
import {
    normalizeTruthGenerationSettings,
    TRUTH_DEFAULT_GENERATION_SETTINGS,
    type TruthGenerationSettings
} from '../../truth/runner';
import { TruthModal } from './TruthModal';

const SettingsBody = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
    width: '100%',
    minWidth: 0
});

const Section = styledComponent('section', {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    width: '100%',
    minWidth: 0
});

const SectionTitle = styledComponent('h3', {
    margin: 0,
    color: '#dce8eb',
    fontSize: 13,
    letterSpacing: '0.02em'
});

const ModelList = styledComponent('div', {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    width: '100%',
    minWidth: 0
});

const ModelRow = styledComponent('div', {
    display: 'grid',
    // Stack by default; the sm prop below enables two columns only when the
    // modal has enough room for both minimum tracks.
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    minWidth: 0,
    padding: 10,
    border: '1px solid #2b383f',
    borderRadius: 9,
    background: '#0d1419'
});

const ModelChoice = styledComponent('label', {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    minWidth: 0,
    color: '#d5e1e5',
    fontSize: 12,
    cursor: 'pointer'
});

const ModelChoiceText = styledComponent('span', {
    minWidth: 0,
    overflowWrap: 'anywhere'
});

const EndpointInput = styledComponent('input', {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    padding: '8px 10px',
    border: '1px solid #35434b',
    borderRadius: 7,
    background: '#111a20',
    color: '#e7f0f2',
    fontFamily: "'SFMono-Regular', Consolas, monospace",
    fontSize: 11,
    outline: 'none'
}) as unknown as React.ForwardRefExoticComponent<
    React.InputHTMLAttributes<HTMLInputElement> & { theme?: any; [breakpoint: string]: any }
>;

const SamplingGrid = styledComponent('div', {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: 12,
    width: '100%',
    minWidth: 0
});

const SamplingField = styledComponent('label', {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    width: '100%',
    minWidth: 0,
    color: '#9fb0b8',
    fontSize: 11,
    fontWeight: 600
});

const NumberInput = styledComponent('input', {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    padding: '8px 10px',
    border: '1px solid #35434b',
    height: 36,
    borderRadius: 7,
    background: '#111a20',
    color: '#e7f0f2',
    fontFamily: "'SFMono-Regular', Consolas, monospace",
    fontSize: 12,
    outline: 'none'
}) as unknown as React.ForwardRefExoticComponent<
    React.InputHTMLAttributes<HTMLInputElement> & { theme?: any; [breakpoint: string]: any }
>;

const Note = styledComponent('p', {
    margin: 0,
    minWidth: 0,
    overflowWrap: 'anywhere',
    color: '#91a3ab',
    fontSize: 11,
    lineHeight: 1.55
});

const Actions = styledComponent('div', {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 10,
    minWidth: 0
});

const DoneButton = styledComponent('button', {
    appearance: 'none',
    padding: '8px 14px',
    border: '1px solid #4d716d',
    borderRadius: 7,
    background: '#173b38',
    color: '#b8f5e8',
    fontFamily: 'inherit',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer'
}) as unknown as React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>>;

export interface TruthSettingsModel {
    id: string;
    label: string;
    endpoint: string;
    selected: boolean;
    disabled?: boolean;
    endpointDisabled?: boolean;
    endpointNote?: string;
}

export interface TruthSettingsDialogProps {
    models: readonly TruthSettingsModel[];
    settings: TruthGenerationSettings;
    onClose: () => void;
    onToggleModel: (modelId: string) => void;
    onEndpointChange: (modelId: string, endpoint: string) => void;
    onApply: (settings: TruthGenerationSettings) => void;
    providerUrl?: string;
    providerError?: string;
    providerLoading?: boolean;
    onProviderUrlChange?: (url: string) => void;
    onLoadModels?: () => void;
    /** Discovered suite copy; counts come from the actual injected subset. */
    suiteName?: string;
    suiteDescription?: string;
    questionCount?: number;
    categoryCount?: number;
}

/** Operator settings; model/endpoint edits write through immediately. */
export function TruthSettingsDialog({
    models,
    settings,
    onClose,
    onToggleModel,
    onEndpointChange,
    onApply,
    providerUrl = '',
    providerError,
    providerLoading = false,
    onProviderUrlChange,
    onLoadModels,
    suiteName = AGENTIC_BENCHMARK_NAME,
    suiteDescription,
    questionCount,
    categoryCount
}: TruthSettingsDialogProps) {
    const [draft, setDraft] = React.useState<Record<keyof TruthGenerationSettings, string>>(() => ({
        temperature: String(settings.temperature),
        topP: String(settings.topP),
        maxTokens: String(settings.maxTokens),
        seed: String(settings.seed)
    }));

    const [endpointDrafts, setEndpointDrafts] = React.useState<Record<string, string>>(() =>
        Object.fromEntries(models.map((model) => [model.id, model.endpoint]))
    );

    const updateDraft = (key: keyof TruthGenerationSettings, value: string) => {
        setDraft((current) => ({ ...current, [key]: value }));
    };

    const updateEndpoint = (modelId: string, value: string) => {
        // Keep a local typing buffer; the reactive store refresh is deferred.
        setEndpointDrafts((current) => ({ ...current, [modelId]: value }));
        onEndpointChange(modelId, value);
    };

    const apply = () => {
        const numeric = (key: keyof TruthGenerationSettings): number => {
            const raw = draft[key].trim();
            if (raw.length === 0) return TRUTH_DEFAULT_GENERATION_SETTINGS[key];
            const parsed = Number(raw);
            return Number.isFinite(parsed) ? parsed : TRUTH_DEFAULT_GENERATION_SETTINGS[key];
        };
        onApply(
            normalizeTruthGenerationSettings({
                temperature: numeric('temperature'),
                topP: numeric('topP'),
                maxTokens: numeric('maxTokens'),
                seed: numeric('seed')
            })
        );
    };

    return (
        <TruthModal
            title="Benchmark settings"
            titleId="truth-settings-title"
            onClose={onClose}
            testId="truth-settings-dialog"
        >
            <SettingsBody>
                {onLoadModels ? (
                    <Section aria-label="Provider catalog">
                        <SectionTitle>Provider catalog</SectionTitle>
                        <EndpointInput
                            type="text"
                            value={providerUrl}
                            disabled={providerLoading}
                            aria-label="Provider base URL"
                            spellCheck={false}
                            onChange={(event) => onProviderUrlChange?.(event.target.value)}
                        />
                        <Actions>
                            <DoneButton
                                type="button"
                                disabled={providerLoading}
                                onClick={onLoadModels}
                            >
                                {providerLoading ? 'Loading…' : 'Load Models'}
                            </DoneButton>
                        </Actions>
                        {providerError ? <Note role="alert">{providerError}</Note> : null}
                    </Section>
                ) : null}
                <Section>
                    <SectionTitle>Loaded models and endpoints</SectionTitle>
                    <ModelList>
                        {models.length === 0 ? <Note>No provider models are loaded.</Note> : null}
                        {models.map((model) => (
                            <ModelRow
                                key={model.id}
                                sm={{ gridTemplateColumns: 'minmax(180px, 1fr) minmax(220px, 1.4fr)' }}
                            >
                                <ModelChoice>
                                    <input
                                        type="checkbox"
                                        checked={model.selected}
                                        disabled={model.disabled}
                                        aria-label={`Select ${model.label}`}
                                        onChange={() => onToggleModel(model.id)}
                                    />
                                    <ModelChoiceText>{model.label}</ModelChoiceText>
                                </ModelChoice>
                                <EndpointInput
                                    type="text"
                                    value={endpointDrafts[model.id] ?? model.endpoint}
                                    disabled={model.endpointDisabled}
                                    aria-label={`Endpoint for ${model.label}`}
                                    spellCheck={false}
                                    title={model.endpointNote ?? model.endpoint}
                                    onChange={(event) => updateEndpoint(model.id, event.target.value)}
                                />
                            </ModelRow>
                        ))}
                    </ModelList>
                </Section>

                <Section>
                    <SectionTitle>Quick generation settings</SectionTitle>
                    <SamplingGrid sm={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                        <SamplingField>
                            Max tokens
                            <NumberInput
                                type="number"
                                min={1}
                                step={1}
                                value={draft.maxTokens}
                                aria-label="Max tokens"
                                onChange={(event) => updateDraft('maxTokens', event.target.value)}
                            />
                        </SamplingField>
                        <SamplingField>
                            Temperature
                            <NumberInput
                                type="number"
                                min={0}
                                step={0.1}
                                value={draft.temperature}
                                aria-label="Temperature"
                                onChange={(event) => updateDraft('temperature', event.target.value)}
                            />
                        </SamplingField>
                        <SamplingField>
                            Top P
                            <NumberInput
                                type="number"
                                min={0}
                                max={1}
                                step={0.05}
                                value={draft.topP}
                                aria-label="Top P"
                                onChange={(event) => updateDraft('topP', event.target.value)}
                            />
                        </SamplingField>
                        <SamplingField>
                            Seed
                            <NumberInput
                                type="number"
                                min={0}
                                step={1}
                                value={draft.seed}
                                aria-label="Seed"
                                onChange={(event) => updateDraft('seed', event.target.value)}
                            />
                        </SamplingField>
                    </SamplingGrid>
                </Section>

                <Section aria-label="Suite and metric notes">
                    <Note>
                        {`${suiteName} — ${
                            questionCount === undefined
                                ? 'the discovered question set'
                                : `${questionCount} discovered ${questionCount === 1 ? 'question' : 'questions'}`
                        }${
                            categoryCount === undefined
                                ? ''
                                : ` across ${categoryCount} ${categoryCount === 1 ? 'category' : 'categories'}`
                        }.`}
                    </Note>
                    {suiteDescription ? <Note>{suiteDescription}</Note> : null}
                    <Note>Quick = 1 attempt per discovered question.</Note>
                    <Note>
                        Elapsed wall time is reported by the runner per model. Category elapsed is the
                        sum of completed question durations; detail duration remains per question.
                    </Note>
                    <Note>
                        Metrics use completion/output tokens only. Provider-reported usage is preferred;
                        streamed character estimates are marked ~.
                    </Note>
                    <Note>
                        Model selection and endpoint edits apply to the next Run. No run starts automatically.
                    </Note>
                </Section>

                <Actions>
                    <DoneButton type="button" onClick={apply}>
                        Done
                    </DoneButton>
                </Actions>
            </SettingsBody>
        </TruthModal>
    );
}
