import { isNumber, isObject, isString } from '@presource/core';
import type { TruthTool } from '../../truth/types';

// Every simulator is local and deterministic. Validation happens before any
// arithmetic or lookup so malformed model arguments cannot leak into a result.
const argumentsRecord = (args: unknown): Record<string, unknown> => {
    if (!isObject(args)) throw new Error('Tool arguments must be a JSON object.');
    return args as Record<string, unknown>;
};

const numberArgument = (args: unknown, key: string): number => {
    const value = argumentsRecord(args)[key];
    if (!isNumber(value) || !Number.isFinite(value)) {
        throw new Error(`${key} must be a finite number.`);
    }
    return value;
};

const stringArgument = (args: unknown, key: string, nonEmpty = false): string => {
    const value = argumentsRecord(args)[key];
    if (!isString(value) || (nonEmpty && value.trim().length === 0)) {
        throw new Error(`${key} must be a ${nonEmpty ? 'non-empty ' : ''}string.`);
    }
    return value;
};

const numberPair = (args: unknown): { a: number; b: number } => ({
    a: numberArgument(args, 'a'),
    b: numberArgument(args, 'b'),
});

const hasOwn = (record: Readonly<Record<string, unknown>>, key: string): boolean =>
    Object.prototype.hasOwnProperty.call(record, key);

// Fixed weather fixtures keep the original Paris behavior and add three more
// cities without network access or dependence on the current date.
const WEATHER_TEMPERATURES: Readonly<Record<string, number>> = {
    Paris: 21,
    London: 14,
    Tokyo: 27,
    'New York': 18,
};

export const weatherResult = (args: unknown): { city: string; temperatureC: number } => {
    const city = stringArgument(args, 'city', true);
    if (!hasOwn(WEATHER_TEMPERATURES, city)) {
        throw new Error(`Unknown weather city “${city}”.`);
    }
    return { city, temperatureC: WEATHER_TEMPERATURES[city] as number };
};

// Arithmetic results use distinct field names so the grader can verify both the
// operation and its exact simulated payload rather than trusting the answer.
export const addResult = (args: unknown): { total: number } => {
    const { a, b } = numberPair(args);
    return { total: a + b };
};

export const subtractResult = (args: unknown): { difference: number } => {
    const { a, b } = numberPair(args);
    return { difference: a - b };
};

export const multiplyResult = (args: unknown): { product: number } => {
    const { a, b } = numberPair(args);
    return { product: a * b };
};

export const divideResult = (args: unknown): { quotient: number } => {
    const { a, b } = numberPair(args);
    if (b === 0) throw new Error('b must not be zero.');
    return { quotient: a / b };
};

// Text tools operate only on the supplied string; no locale or external corpus
// is consulted. Word counting uses a small deterministic ASCII token pattern.
export const textLengthResult = (args: unknown): { length: number } => ({
    length: stringArgument(args, 'text').length,
});

export const wordCountResult = (args: unknown): { count: number } => {
    const text = stringArgument(args, 'text').trim();
    const words = text.length === 0 ? [] : text.match(/[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*/g) ?? [];
    return { count: words.length };
};

export const findTextResult = (args: unknown): { found: boolean; index: number } => {
    const text = stringArgument(args, 'text');
    const needle = stringArgument(args, 'needle');
    const index = text.indexOf(needle);
    return { found: index >= 0, index };
};

// Unit conversions use fixed scale factors and return both input and output for
// exact result verification. Selected fixtures produce integer outputs.
export const fahrenheitToCelsiusResult = (args: unknown): { fahrenheit: number; celsius: number } => {
    const fahrenheit = numberArgument(args, 'value');
    return { fahrenheit, celsius: (fahrenheit - 32) * 5 / 9 };
};

export const celsiusToFahrenheitResult = (args: unknown): { celsius: number; fahrenheit: number } => {
    const celsius = numberArgument(args, 'value');
    return { celsius, fahrenheit: celsius * 9 / 5 + 32 };
};

export const metersToCentimetersResult = (args: unknown): { meters: number; centimeters: number } => {
    const meters = numberArgument(args, 'value');
    return { meters, centimeters: meters * 100 };
};

export const kilometersToMetersResult = (args: unknown): { kilometers: number; meters: number } => {
    const kilometers = numberArgument(args, 'value');
    return { kilometers, meters: kilometers * 1000 };
};

// Dictionary and personnel records are immutable source data. Returned arrays
// are copies so a consumer cannot mutate the fixture for a later simulation.
interface DictionaryEntry {
    definition: string;
    synonyms: readonly string[];
}

const DICTIONARY: Readonly<Record<string, DictionaryEntry>> = {
    serendipity: {
        definition: 'a happy discovery by chance',
        synonyms: ['luck', 'fortune'],
    },
    candid: {
        definition: 'honest and direct',
        synonyms: ['frank', 'open'],
    },
};

export const dictionaryLookupResult = (args: unknown): {
    found: true;
    term: string;
    definition: string;
    synonyms: string[];
} => {
    const term = stringArgument(args, 'term', true);
    if (!hasOwn(DICTIONARY, term)) throw new Error(`Unknown dictionary term “${term}”.`);
    const entry = DICTIONARY[term] as DictionaryEntry;
    return {
        found: true,
        term,
        definition: entry.definition,
        synonyms: [...entry.synonyms],
    };
};

interface PersonnelRecord {
    name: string;
    team: string;
    skills: readonly string[];
}

const PERSONNEL: Readonly<Record<string, PersonnelRecord>> = {
    ada: { name: 'Ada', team: 'compiler', skills: ['typescript', 'testing'] },
    grace: { name: 'Grace', team: 'systems', skills: ['cobol', 'compilers'] },
};

export const recordLookupResult = (args: unknown): {
    id: string;
    name: string;
    team: string;
    skills: string[];
} => {
    const id = stringArgument(args, 'id', true);
    if (!hasOwn(PERSONNEL, id)) throw new Error(`Unknown record id “${id}”.`);
    const record = PERSONNEL[id] as PersonnelRecord;
    return { id, name: record.name, team: record.team, skills: [...record.skills] };
};

// Array tools validate every element and return fresh arrays/objects, making
// nested result shapes safe to inspect in the full runner transcript.
const numberArray = (args: unknown, nonEmpty: boolean): number[] => {
    const values = argumentsRecord(args).values;
    if (!Array.isArray(values) || (nonEmpty && values.length === 0)
        || values.some((value) => !isNumber(value) || !Number.isFinite(value))) {
        throw new Error(`values must be ${nonEmpty ? 'a non-empty' : 'an'} array of finite numbers.`);
    }
    return [...values] as number[];
};

export const arraySummaryResult = (args: unknown): {
    count: number;
    total: number;
    minimum: number;
    maximum: number;
} => {
    const values = numberArray(args, true);
    return {
        count: values.length,
        total: values.reduce((sum, value) => sum + value, 0),
        minimum: Math.min(...values),
        maximum: Math.max(...values),
    };
};

export const evenValuesResult = (args: unknown): { values: number[] } => ({
    values: numberArray(args, false).filter((value) => value % 2 === 0),
});

// Tool descriptors are shared by the category and its focused tests. Each
// descriptor exposes only a local simulator; no model-provided result is used.
export const weatherTool: TruthTool = { name: 'weather', simulate: weatherResult };
export const addTool: TruthTool = { name: 'add', simulate: addResult };
export const subtractTool: TruthTool = { name: 'subtract', simulate: subtractResult };
export const multiplyTool: TruthTool = { name: 'multiply', simulate: multiplyResult };
export const divideTool: TruthTool = { name: 'divide', simulate: divideResult };
export const textLengthTool: TruthTool = { name: 'textLength', simulate: textLengthResult };
export const wordCountTool: TruthTool = { name: 'wordCount', simulate: wordCountResult };
export const findTextTool: TruthTool = { name: 'findText', simulate: findTextResult };
export const fahrenheitToCelsiusTool: TruthTool = {
    name: 'fahrenheitToCelsius',
    simulate: fahrenheitToCelsiusResult,
};
export const celsiusToFahrenheitTool: TruthTool = {
    name: 'celsiusToFahrenheit',
    simulate: celsiusToFahrenheitResult,
};
export const metersToCentimetersTool: TruthTool = {
    name: 'metersToCentimeters',
    simulate: metersToCentimetersResult,
};
export const kilometersToMetersTool: TruthTool = {
    name: 'kilometersToMeters',
    simulate: kilometersToMetersResult,
};
export const dictionaryLookupTool: TruthTool = {
    name: 'dictionaryLookup',
    simulate: dictionaryLookupResult,
};
export const recordLookupTool: TruthTool = { name: 'recordLookup', simulate: recordLookupResult };
export const arraySummaryTool: TruthTool = { name: 'arraySummary', simulate: arraySummaryResult };
export const evenValuesTool: TruthTool = { name: 'evenValues', simulate: evenValuesResult };
