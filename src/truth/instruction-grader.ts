import type {
    TruthGradeResult,
    TruthInstructionConstraint,
    TruthJsonKind,
} from './types';

export interface InstructionValidation {
    correct: boolean;
    failures: readonly string[];
}

type TextConstraint = Extract<TruthInstructionConstraint, { type: 'contains' | 'excludes' }>;
type PlaceholderConstraint = Extract<TruthInstructionConstraint, { type: 'placeholder' }>;
type TextConstraintMetadata = TextConstraint & { match?: 'word' | 'substring' };
type PlaceholderConstraintMetadata = PlaceholderConstraint & { template?: string };

const normalizeNewlines = (value: string): string => value.replace(/\r\n?/g, '\n');

// Whitespace-delimited word counts intentionally follow the prompt contract:
// punctuation attached to a word does not create another word. Bullet markers
// are structural list syntax, not words, so they are removed before counting.
const wordCount = (value: string): number => {
    const withoutBullets = normalizeNewlines(value)
        .split('\n')
        .map((line) => line.replace(/^[\t ]*(?:[-*]|\d+[.)])[\t ]+/, ''))
        .join('\n');
    const trimmed = withoutBullets.trim();
    return trimmed ? trimmed.split(/\s+/u).length : 0;
};

const paragraphCount = (value: string): number => {
    const normalized = normalizeNewlines(value);
    if (!normalized.trim()) return 0;
    return normalized
        .split(/\n[\t ]*\n+/)
        .map((paragraph) => paragraph.trim())
        .filter((paragraph) => paragraph.length > 0).length;
};

const bulletCount = (value: string): number =>
    normalizeNewlines(value)
        .split('\n')
        .filter((line) => /^[\t ]*(?:[-*]|\d+[.)])[\t ]+/.test(line)).length;

const nonEmptyLineCount = (value: string): number =>
    normalizeNewlines(value)
        .split('\n')
        .filter((line) => line.trim().length > 0).length;

const normalized = (value: string, caseSensitive: boolean): string =>
    caseSensitive ? value : value.toLowerCase();

// Escape all regex metacharacters before using constraint data as a pattern.
// Unicode letter/number/underscore lookarounds provide word boundaries even
// when a response contains non-ASCII text, unlike JavaScript's ASCII \b.
const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const wordBoundaryPattern = (value: string): string => {
    const phrase = value.trim().split(/\s+/u).map(escapeRegex).join('\\s+');
    return `(?<![\\p{L}\\p{N}_])${phrase}(?![\\p{L}\\p{N}_])`;
};

const textPattern = (constraint: TextConstraint, value: string): string => {
    const match = (constraint as TextConstraintMetadata).match ?? 'word';
    // Only an explicit substring constraint opts into literal substring
    // matching; ordinary words and phrases use the outer boundaries above.
    return match === 'substring' ? escapeRegex(value) : wordBoundaryPattern(value);
};

const textPresent = (response: string, constraint: TextConstraint, value: string): boolean => {
    const caseSensitive = constraint.caseSensitive ?? false;
    const flags = caseSensitive ? 'u' : 'iu';
    return new RegExp(textPattern(constraint, value), flags).test(response);
};

const jsonKindMatches = (value: unknown, kind: TruthJsonKind): boolean => {
    if (kind === 'array') return Array.isArray(value);
    if (kind === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
    return typeof value === kind;
};

const jsonShapeFailure = (
    response: string,
    fields: readonly { key: string; kind: TruthJsonKind }[],
    allowAdditional: boolean,
): string | undefined => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(response.trim());
    } catch {
        return 'Response is not a single valid JSON value.';
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return 'JSON response must be an object.';
    }
    const object = parsed as Record<string, unknown>;
    const failures: string[] = [];
    for (const field of fields) {
        if (!Object.prototype.hasOwnProperty.call(object, field.key)) {
            failures.push(`missing field “${field.key}”`);
        } else if (!jsonKindMatches(object[field.key], field.kind)) {
            failures.push(`field “${field.key}” must be ${field.kind}`);
        }
    }
    if (!allowAdditional) {
        const allowed = new Set(fields.map((field) => field.key));
        const additional = Object.keys(object).filter((key) => !allowed.has(key));
        if (additional.length) failures.push(`additional field(s): ${additional.join(', ')}`);
    }
    return failures.length ? failures.join('; ') : undefined;
};

/** Evaluate every constraint and retain all explanatory failures. */
export function validateInstructionResponse(
    response: string,
    constraints: readonly TruthInstructionConstraint[],
): InstructionValidation {
    if (typeof response !== 'string') {
        return { correct: false, failures: ['The model response is not text.'] };
    }
    if (!response.trim()) {
        return { correct: false, failures: ['Response must not be empty.'] };
    }
    const failures: string[] = [];

    for (const constraint of constraints) {
        switch (constraint.type) {
            case 'contains': {
                for (const value of constraint.values) {
                    if (!textPresent(response, constraint, value)) {
                        failures.push(`missing required text “${value}”`);
                    }
                }
                break;
            }
            case 'excludes': {
                for (const value of constraint.values) {
                    if (textPresent(response, constraint, value)) {
                        failures.push(`forbidden text “${value}” is present`);
                    }
                }
                break;
            }
            case 'letterCase': {
                const letters = response.match(/\p{L}/gu) ?? [];
                const valid = letters.length > 0 && letters.every((letter) =>
                    constraint.case === 'upper' ? letter === letter.toUpperCase() : letter === letter.toLowerCase(),
                );
                if (!valid) failures.push(`Response must contain only ${constraint.case}case letters.`);
                break;
            }
            case 'wordCount': {
                const count = wordCount(response);
                if (count < constraint.min || count > constraint.max) {
                    failures.push(`word count ${count} is outside ${constraint.min}–${constraint.max}`);
                }
                break;
            }
            case 'paragraphCount': {
                const count = paragraphCount(response);
                if (count !== constraint.count) {
                    failures.push(`paragraph count ${count} does not equal ${constraint.count}`);
                }
                break;
            }
            case 'bulletCount': {
                const count = bulletCount(response);
                if (count !== constraint.count) {
                    failures.push(`bullet count ${count} does not equal ${constraint.count}`);
                }
                break;
            }
            case 'lineCount': {
                const count = nonEmptyLineCount(response);
                if (count !== constraint.count) {
                    failures.push(`non-empty line count ${count} does not equal ${constraint.count}`);
                }
                break;
            }
            case 'startsWith': {
                const caseSensitive = constraint.caseSensitive ?? true;
                const actual = normalized(response, caseSensitive);
                const expected = normalized(constraint.text, caseSensitive);
                if (!actual.startsWith(expected)) failures.push(`Response must start with “${constraint.text}”.`);
                break;
            }
            case 'endsWith': {
                const caseSensitive = constraint.caseSensitive ?? true;
                const actual = normalized(response, caseSensitive);
                const expected = normalized(constraint.text, caseSensitive);
                if (!actual.endsWith(expected)) failures.push(`Response must end with “${constraint.text}”.`);
                break;
            }
            case 'jsonShape': {
                const failure = jsonShapeFailure(
                    response,
                    constraint.fields,
                    constraint.allowAdditional ?? false,
                );
                if (failure) failures.push(failure);
                break;
            }
            case 'placeholder': {
                const template = (constraint as PlaceholderConstraintMetadata).template;
                if (typeof template !== 'string' || !template) {
                    // A replacement alone cannot prove that the source context
                    // was rewritten, so placeholder metadata is mandatory.
                    failures.push('placeholder template metadata is missing');
                    break;
                }
                if (!template.includes(constraint.token)) {
                    failures.push(`placeholder template does not contain “${constraint.token}”`);
                    break;
                }
                if (response.includes(constraint.token)) {
                    failures.push(`placeholder “${constraint.token}” was not replaced`);
                }
                const expected = template.split(constraint.token).join(constraint.replacement);
                const actualContext = normalizeNewlines(response).trim();
                const expectedContext = normalizeNewlines(expected).trim();
                if (actualContext !== expectedContext) {
                    if (!response.includes(constraint.replacement)) {
                        failures.push(`replacement “${constraint.replacement}” is missing`);
                    }
                    failures.push(`Response does not preserve the supplied template with “${constraint.token}” replaced by “${constraint.replacement}”.`);
                }
                break;
            }
            default: {
                // This branch also protects JavaScript callers with malformed
                // data; TypeScript's discriminated union handles valid tasks.
                failures.push(`Unsupported instruction constraint ${(constraint as { type?: unknown }).type}.`);
            }
        }
    }

    return { correct: failures.length === 0, failures };
}

export function gradeInstructionResponse(
    response: string,
    constraints: readonly TruthInstructionConstraint[],
): TruthGradeResult {
    const validation = validateInstructionResponse(response, constraints);
    if (validation.correct) {
        return {
            status: 'correct',
            detail: `All ${constraints.length} instruction constraint(s) passed.`,
        };
    }
    return {
        status: 'incorrect',
        detail: `Instruction constraint failure(s): ${validation.failures.join('; ')}`,
    };
}
