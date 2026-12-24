// truth/answer.ts — the shared final-answer protocol and response normalization.
// The runner and every grader use these helpers so raw artifacts and grading
// inputs cannot diverge between one-shot and conversation execution.
import type { TruthGradingContext, TruthTask } from './types';

// Keep the instruction as a suffix rather than a system message. The task
// prompt remains immutable, while the actual prompted text is persisted by the
// runner for transcripts and token estimates.
export const TRUTH_ANSWER_PROTOCOL_SUFFIX =
    '\n\nFinal-answer protocol: prefer the raw JSON textual tool envelope '
    + '{"tool":"respond","arguments":{"answer":42}}. '
    + 'Replace 42 with the requested answer; the answer must be the sole argument and may be any JSON value. '
    + 'You may wrap that one envelope in one ```json, ```tool, ```tool_call, or unlabeled fence. '
    + 'Otherwise, return only the exact requested plain-text answer, with no explanation.';

/** Append the protocol once, without changing the caller's task prompt. */
export function withTruthAnswerProtocol(prompt: string): string {
    // Includes also recognizes a suffix followed by trailing whitespace, which
    // makes repeated application idempotent even after prompt normalization.
    return prompt.includes(TRUTH_ANSWER_PROTOCOL_SUFFIX)
        ? prompt
        : `${prompt}${TRUTH_ANSWER_PROTOCOL_SUFFIX}`;
}

export interface TruthWholeJsonCandidate {
    text: string;
    fenced: boolean;
    language: string;
}

export type TruthWholeJsonFenceMode = 'json' | 'respond';

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

const hasOwn = (value: Record<string, unknown>, key: string): boolean =>
    Object.prototype.hasOwnProperty.call(value, key);

/** Match only the canonical final-answer tool name. */
export const isRespondToolName = (value: unknown): value is string =>
    value === 'respond';
export const isRespondLikeToolName = (value: unknown): boolean =>
    typeof value === 'string' && value.trim().toLowerCase() === 'respond';

// Only quoted JSON-like keys are considered when scanning surrounding prose.
// Unquoted keys are handled by the whole-object scanner below, which prevents
// JavaScript source such as `const call = { tool: "respond" }` from matching.
const respondMarker = /\{[\s\S]*?["']tool["']\s*:\s*["']\s*respond\s*["']/iu;
const respondFieldsMarker = /["']tool["']\s*:\s*["']\s*respond\s*["'][\s\S]*["']arguments["']\s*:/iu;
const hasRespondMarker = (response: string): boolean =>
    respondMarker.test(response) || respondFieldsMarker.test(response);

// Compiling without executing distinguishes valid JavaScript source containing
// a respond-like object from prose surrounding a JSON envelope. Export/import
// declarations are stripped just enough for the same syntax check used by the
// local code runtime; the response itself is never evaluated here.
const isJavaScriptSource = (response: string): boolean => {
    // Markdown fences are response wrappers, not JavaScript template literals
    // for purposes of this source/prose distinction.
    if (response.includes('```')) return false;
    // Declaration prefixes also cover TypeScript source that the JavaScript
    // syntax checker cannot parse (for example, type annotations).
    if (/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|type|interface|enum|import)\b/.test(response.trimStart())) {
        return true;
    }
    const source = response
        .replace(/^\s*export\s+default\s+(?=(?:async\s+)?function\b|class\b)/gm, '')
        .replace(/^\s*export\s+(?=(?:async\s+)?function\b|class\b|const\b|let\b|var\b)/gm, '')
        .replace(/^\s*export\s*\{[^}]*\};\s*$/gm, '')
        .replace(/^\s*import\s+[\s\S]*?;\s*$/gm, '');
    try {
        new Function(source);
        return true;
    } catch {
        return false;
    }
};
const respondFences = new Set(['', 'json', 'tool', 'tool_call']);
// Exact JSON answers may use a JSON-labeled or unlabeled whole fence. Tool-
// labeled fences are reserved for explicit respond envelopes below.
const jsonFences = new Set(['', 'json']);

// A candidate is either the complete trimmed response or one complete fence.
// In particular, this does not extract an object from surrounding prose: the
// respond parser uses that distinction to reject prose around an envelope.
export function wholeJsonCandidate(
    response: string,
    mode: TruthWholeJsonFenceMode = 'json',
): TruthWholeJsonCandidate | undefined {
    if (typeof response !== 'string') return undefined;
    const trimmed = response.trim();
    if (!trimmed) return undefined;

    // Raw JSON (including primitive JSON answers) is already a whole candidate.
    // A fence inside a JSON string does not make the response a fenced answer.
    if (!trimmed.startsWith('```')) {
        return { text: trimmed, fenced: false, language: '' };
    }

    // Exactly two delimiters are required. More than one fence, an unclosed
    // fence, or a fence with prose outside it is not a whole JSON candidate.
    if ((trimmed.match(/```/g) ?? []).length !== 2 || !trimmed.endsWith('```')) {
        return undefined;
    }
    const closing = trimmed.length - 3;
    const content = trimmed.slice(3, closing);
    const newline = content.indexOf('\n');
    const header = newline >= 0 ? content.slice(0, newline).trim() : '';
    let language = '';
    let body = '';
    if (newline >= 0 && /^(?:tool_call|tool|json|[a-z_][\w-]*)?$/iu.test(header)) {
        // Standard form: the opening line contains only its language label.
        language = header.toLowerCase();
        body = content.slice(newline + 1).trim();
    } else {
        // Also accept compact forms such as ```json{"answer":42}``` and
        // compact bodies with a newline before the closing fence.
        const compactLanguage = /^(tool_call|tool|json)/iu.exec(content);
        if (compactLanguage) {
            language = compactLanguage[0].toLowerCase();
            body = content.slice(compactLanguage[0].length).trim();
        } else {
            body = content.trim();
        }
    }
    const allowed = mode === 'respond' ? respondFences : jsonFences;
    if (!allowed.has(language) || !body) return undefined;
    return { text: body, fenced: true, language };
}

const onlyWhitespace = (text: string): boolean => /^\s*$/.test(text);

// Scan a whole JSON-like object without evaluating model-provided code. The
// scanner accepts quoted or identifier keys (including leading extra fields),
// balanced nested values, and malformed/trailing-comma objects. It records only
// top-level tool names, so nested respond-looking answer data stays ordinary.
const wholeObjectHasRespondTool = (response: string): boolean => {
    const text = response.trim();
    if (!text.startsWith('{')) return false;
    let index = 1;
    let found = false;

    const skipWhitespace = (): void => {
        while (index < text.length && /\s/u.test(text[index])) index += 1;
    };
    const skipString = (): boolean => {
        const quote = text[index];
        index += 1;
        while (index < text.length) {
            if (text[index] === '\\') {
                index += 2;
                continue;
            }
            if (text[index] === quote) {
                index += 1;
                return true;
            }
            index += 1;
        }
        return false;
    };
    const readKey = (): string | undefined => {
        skipWhitespace();
        const quote = text[index];
        if (quote === '"' || quote === "'") {
            index += 1;
            const start = index;
            while (index < text.length) {
                if (text[index] === '\\') {
                    index += 2;
                    continue;
                }
                if (text[index] === quote) {
                    const key = text.slice(start, index);
                    index += 1;
                    return key;
                }
                index += 1;
            }
            return undefined;
        }
        const match = /^[A-Za-z_$][\w$]*/.exec(text.slice(index));
        if (!match) return undefined;
        index += match[0].length;
        return match[0];
    };
    const skipValue = (): { end: number; value: string } => {
        const start = index;
        let depth = 0;
        while (index < text.length) {
            const character = text[index];
            if (character === '"' || character === "'") {
                if (!skipString()) return { end: index, value: text.slice(start) };
                continue;
            }
            if (character === '{' || character === '[') {
                depth += 1;
                index += 1;
                continue;
            }
            if (character === '}' || character === ']') {
                if (depth === 0) return { end: index, value: text.slice(start, index) };
                depth -= 1;
                index += 1;
                continue;
            }
            if (character === ',' && depth === 0) {
                return { end: index, value: text.slice(start, index) };
            }
            index += 1;
        }
        return { end: index, value: text.slice(start) };
    };

    while (index < text.length) {
        skipWhitespace();
        if (text[index] === ',') {
            index += 1;
            continue;
        }
        if (text[index] === '}') {
            return found && onlyWhitespace(text.slice(index + 1));
        }
        const key = readKey();
        if (key === undefined) return found;
        skipWhitespace();
        if (text[index] !== ':') return found;
        index += 1;
        const { end, value } = skipValue();
        const trimmed = value.trim();
        const quoted = /^(['"])(.*?)\1/.exec(trimmed);
        const firstToken = quoted?.[2] ?? trimmed.split(/\s+/u)[0];
        if (key === 'tool' && isRespondLikeToolName(firstToken)) found = true;
        index = end;
        skipWhitespace();
        if (text[index] === ',') {
            index += 1;
            continue;
        }
        if (text[index] === '}') {
            return found && onlyWhitespace(text.slice(index + 1));
        }
        if (index >= text.length) return found;
        return found;
    }
    return found;
};

export type TruthAnswerResponseParse =
    | { status: 'none' }
    | {
          status: 'valid';
          answer: unknown;
          response: string;
          envelope: Record<string, unknown>;
      }
    | { status: 'malformed'; error: string };

// JSON.parse can produce Infinity for values such as 1e400. Validate the
// complete submitted value recursively before stringifying it for graders.
const isFiniteJsonValue = (value: unknown, seen = new WeakSet<object>()): boolean => {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
    if (typeof value === 'number') return Number.isFinite(value);
    if (typeof value !== 'object') return false;
    if (seen.has(value)) return false;
    seen.add(value);
    if (Array.isArray(value)) return value.every((entry) => isFiniteJsonValue(entry, seen));
    if (!isRecord(value)) return false;
    return Object.values(value).every((entry) => isFiniteJsonValue(entry, seen));
};

// Serialize JSON compactly while retaining negative zero at every depth.
// JSON.stringify alone would turn both top-level and nested -0 values into 0,
// which changes exact Object.is-based grading.
const stringifyTruthJson = (value: unknown): string | undefined => {
    if (value === null) return 'null';
    if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
    if (typeof value === 'number') {
        return Object.is(value, -0) ? '-0' : JSON.stringify(value);
    }
    if (Array.isArray(value)) {
        const entries: string[] = [];
        for (const entry of value) {
            const serialized = stringifyTruthJson(entry);
            if (serialized === undefined) return undefined;
            entries.push(serialized);
        }
        return `[${entries.join(',')}]`;
    }
    if (isRecord(value)) {
        const entries: string[] = [];
        for (const [key, entry] of Object.entries(value)) {
            const serialized = stringifyTruthJson(entry);
            if (serialized === undefined) return undefined;
            entries.push(`${JSON.stringify(key)}:${serialized}`);
        }
        return `{${entries.join(',')}}`;
    }
    return undefined;
};

/** Convert an answer to the text consumed by existing string-based graders. */
export function truthAnswerText(answer: unknown): string | undefined {
    if (!isFiniteJsonValue(answer)) return undefined;
    if (typeof answer === 'string') return answer;
    return stringifyTruthJson(answer);
}

const malformedRespond = (error: string): TruthAnswerResponseParse => ({
    status: 'malformed',
    error: `Malformed respond final answer: ${error}`,
});

// Validate the canonical envelope strictly. In particular, a bare {"answer":42}
// object never reaches this function and remains an ordinary exact answer.
const validateRespondEnvelope = (envelope: Record<string, unknown>): TruthAnswerResponseParse => {
    const envelopeKeys = Object.keys(envelope);
    if (envelopeKeys.length !== 2 || !hasOwn(envelope, 'tool') || !hasOwn(envelope, 'arguments')) {
        return malformedRespond('the envelope must contain only tool and arguments fields.');
    }

    let args: unknown = envelope.arguments;
    // Some textual tool producers JSON-encode the arguments object. Accept that
    // existing representation as well as an already-parsed object.
    if (typeof args === 'string') {
        try {
            args = JSON.parse(args);
        } catch {
            return malformedRespond('the arguments field is not valid JSON.');
        }
    }
    if (!isRecord(args)) {
        return malformedRespond('arguments must be a JSON object.');
    }
    const argumentKeys = Object.keys(args);
    if (argumentKeys.length !== 1 || !hasOwn(args, 'answer')) {
        return malformedRespond('arguments must contain only the answer field.');
    }
    const answer = truthAnswerText(args.answer);
    if (answer === undefined) {
        return malformedRespond('answer must be a finite JSON value.');
    }
    return { status: 'valid', answer: args.answer, response: answer, envelope };
};

/**
 * Parse only a whole respond envelope. Other JSON and prose return `none`;
 * malformed explicit respond submissions return a deterministic error.
 */
export function parseTruthAnswerResponse(response: string): TruthAnswerResponseParse {
    if (typeof response !== 'string') return { status: 'none' };
    const candidate = wholeJsonCandidate(response, 'respond');
    if (!candidate) {
        if (wholeObjectHasRespondTool(response)) {
            return malformedRespond('expected one whole JSON-like respond object.');
        }
        return hasRespondMarker(response) && !isJavaScriptSource(response)
            ? malformedRespond('expected one raw JSON envelope or one whole fence.')
            : { status: 'none' };
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(candidate.text);
    } catch {
        if (wholeObjectHasRespondTool(candidate.text)) {
            return malformedRespond('the JSON-like envelope is malformed.');
        }
        return hasRespondMarker(response) && !isJavaScriptSource(response)
            ? malformedRespond('the JSON envelope is malformed.')
            : { status: 'none' };
    }

    // Once a complete JSON value has parsed, nested respond-looking objects are
    // ordinary answer data rather than explicit top-level tool submissions.
    // A top-level array of respond envelopes is still multiple submissions, not
    // one canonical answer; exact array answers are preserved before this parse.
    if (Array.isArray(parsed) && parsed.some((entry) =>
        isRecord(entry) && isRespondLikeToolName(entry.tool))) {
        return malformedRespond('expected one respond envelope, not an array of envelopes.');
    }
    if (!isRecord(parsed)) return { status: 'none' };
    if (!isRespondToolName(parsed.tool)) {
        // A case variant is still an explicit respond submission, but it is not
        // the canonical tool name and must not be rescued by a custom grader.
        return isRespondLikeToolName(parsed.tool)
            ? malformedRespond('the tool name must be exactly “respond”.')
            : { status: 'none' };
    }
    return validateRespondEnvelope(parsed);
}

export interface TruthAnswerPreparation {
    rawResponse: string;
    response: string;
    exactObjectMatch: boolean;
    error?: string;
}

/** Normalize a raw response, optionally preserving an exact object envelope. */
export function prepareTruthAnswerResponse(
    rawResponse: string,
    exactObjectMatch = false,
): TruthAnswerPreparation {
    if (exactObjectMatch) {
        return { rawResponse, response: rawResponse, exactObjectMatch: true };
    }
    const parsed = parseTruthAnswerResponse(rawResponse);
    if (parsed.status === 'valid') {
        return { rawResponse, response: parsed.response, exactObjectMatch: false };
    }
    if (parsed.status === 'malformed') {
        return { rawResponse, response: rawResponse, exactObjectMatch: false, error: parsed.error };
    }
    return { rawResponse, response: rawResponse, exactObjectMatch: false };
}

// A WeakMap avoids adding enumerable internal fields to plugin-visible grading
// contexts. It also prevents a normalized answer string that itself looks like
// a respond envelope from being unwrapped a second time.
interface TruthAnswerMetadata {
    task: TruthTask;
    preparation: TruthAnswerPreparation;
}
const answerMetadata = new WeakMap<object, TruthAnswerMetadata>();

export function markTruthAnswerGrading(
    context: TruthGradingContext,
    preparation: TruthAnswerPreparation,
): void {
    const metadata: TruthAnswerMetadata = { task: context.task, preparation };
    answerMetadata.set(context, metadata);
    // Shallow context wrappers retain the transcript array. Indexing it as a
    // fallback keeps the no-double-normalization marker intact across wrappers.
    answerMetadata.set(context.transcript, metadata);
}

export function truthAnswerGradingMetadata(
    context: TruthGradingContext,
    response?: string,
    task?: TruthTask,
): TruthAnswerPreparation | undefined {
    const transcriptResponse = [...context.transcript].reverse().find((message) => message.role === 'assistant')?.content;
    const matches = (metadata: TruthAnswerMetadata): boolean => {
        if (task && metadata.task !== task) return false;
        const preparation = metadata.preparation;
        // If the transcript contains a different raw final response, this is a
        // new grading request rather than the runner's normalized callback.
        if (response !== undefined && transcriptResponse === response
            && response !== preparation.rawResponse) return false;
        return response === undefined || response === preparation.rawResponse || response === preparation.response;
    };
    const direct = answerMetadata.get(context);
    if (direct && matches(direct)) return direct.preparation;
    const transcript = answerMetadata.get(context.transcript);
    return transcript && matches(transcript) ? transcript.preparation : undefined;
}
