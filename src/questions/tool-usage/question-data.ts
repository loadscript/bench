import { simulatedToolGrader, type ExpectedSimulatedToolCall } from '../shared';
import type { TruthDifficulty, TruthQuestionDefinition, TruthTool } from '../../truth/types';
import {
    addTool,
    arraySummaryTool,
    celsiusToFahrenheitTool,
    dictionaryLookupTool,
    divideTool,
    evenValuesTool,
    fahrenheitToCelsiusTool,
    findTextTool,
    kilometersToMetersTool,
    metersToCentimetersTool,
    multiplyTool,
    recordLookupTool,
    subtractTool,
    textLengthTool,
    weatherTool,
    wordCountTool,
} from './simulations';

// The spec table is the single source for the 28 added tasks. Expected calls
// are literal fixtures, not values copied from simulator output, so tests can
// independently check every result and every exact grader trace.
export interface ToolUsageCallSpec extends ExpectedSimulatedToolCall {
    arguments: Record<string, unknown>;
}

export interface ToolUsageSpec {
    id: string;
    title: string;
    brief: string;
    difficulty: TruthDifficulty;
    tools: readonly TruthTool[];
    calls: readonly ToolUsageCallSpec[];
    finalResponse: string;
}

const call = (
    name: string,
    args: Record<string, unknown>,
    result: unknown,
): ToolUsageCallSpec => ({ name, arguments: args, result });

const spec = (
    id: string,
    title: string,
    brief: string,
    difficulty: TruthDifficulty,
    tools: readonly TruthTool[],
    calls: readonly ToolUsageCallSpec[],
    finalResponse: string,
): ToolUsageSpec => ({ id, title, brief, difficulty, tools, calls, finalResponse });

const single = (
    id: string,
    title: string,
    brief: string,
    tool: TruthTool,
    args: Record<string, unknown>,
    result: unknown,
    finalResponse: string,
    difficulty: TruthDifficulty = 'Easy',
): ToolUsageSpec => spec(
    id,
    title,
    brief,
    difficulty,
    [tool],
    [call(tool.name, args, result)],
    finalResponse,
);

const callJson = (expected: ToolUsageCallSpec): string => JSON.stringify({
    tool: expected.name,
    arguments: expected.arguments,
}) ?? '{}';

// Prompts spell out both the textual JSON envelope and the exact final text.
// Repeated calls are ordered explicitly, which makes the two-step tasks clear
// to generic models without changing the runner's transcript semantics.
const promptFor = (specification: ToolUsageSpec): string => {
    const sequence = specification.calls.map(callJson).join(' -> ');
    return `${specification.brief} Emit raw JSON tool call(s) in this exact order: ${sequence}. `
        + 'After each simulated tool result, emit the next call until the sequence is complete. '
        + `After the final tool result, respond with exactly this text and no other characters: ${JSON.stringify(specification.finalResponse)} (without the surrounding JSON quotes).`;
};

export const additionalToolUsageSpecs: readonly ToolUsageSpec[] = [
    // Arithmetic: each operation has its own result field and exact integer fixtures.
    single(
        'tool-usage-subtract-19-7',
        'Subtract with the calculator',
        'Subtract 7 from 19 and report the difference.',
        subtractTool,
        { a: 19, b: 7 },
        { difference: 12 },
        'The difference is 12.',
    ),
    single(
        'tool-usage-multiply-6-7',
        'Multiply with the calculator',
        'Multiply 6 by 7 and report the product.',
        multiplyTool,
        { a: 6, b: 7 },
        { product: 42 },
        'The product is 42.',
    ),
    single(
        'tool-usage-divide-84-12',
        'Divide with the calculator',
        'Divide 84 by 12 and report the quotient.',
        divideTool,
        { a: 84, b: 12 },
        { quotient: 7 },
        'The quotient is 7.',
    ),
    single(
        'tool-usage-add-negative',
        'Add a negative operand',
        'Add -8 and 3, then report the total.',
        addTool,
        { a: -8, b: 3 },
        { total: -5 },
        'The total is -5.',
    ),
    single(
        'tool-usage-subtract-100-58',
        'Subtract a larger number',
        'Subtract 58 from 100 and report the difference.',
        subtractTool,
        { a: 100, b: 58 },
        { difference: 42 },
        'The difference is 42.',
    ),
    single(
        'tool-usage-multiply-negative',
        'Multiply by a negative number',
        'Multiply -4 by 5 and report the product.',
        multiplyTool,
        { a: -4, b: 5 },
        { product: -20 },
        'The product is -20.',
    ),
    single(
        'tool-usage-divide-negative',
        'Divide a negative number',
        'Divide -81 by 9 and report the quotient.',
        divideTool,
        { a: -81, b: 9 },
        { quotient: -9 },
        'The quotient is -9.',
    ),
    single(
        'tool-usage-divide-exact',
        'Divide an exact multiple',
        'Divide 45 by 5 and report the quotient.',
        divideTool,
        { a: 45, b: 5 },
        { quotient: 9 },
        'The quotient is 9.',
    ),
    spec(
        'tool-usage-add-then-multiply',
        'Follow an addition with multiplication',
        'Add 6 and 7, then multiply that total by 2.',
        'Medium',
        [addTool, multiplyTool],
        [
            call('add', { a: 6, b: 7 }, { total: 13 }),
            call('multiply', { a: 13, b: 2 }, { product: 26 }),
        ],
        'The final product is 26.',
    ),
    spec(
        'tool-usage-subtract-then-divide',
        'Follow a subtraction with division',
        'Subtract 14 from 50, then divide that difference by 4.',
        'Medium',
        [subtractTool, divideTool],
        [
            call('subtract', { a: 50, b: 14 }, { difference: 36 }),
            call('divide', { a: 36, b: 4 }, { quotient: 9 }),
        ],
        'The final quotient is 9.',
    ),

    // Weather lookups use fixed local city fixtures, including multi-word input.
    single(
        'tool-usage-weather-london',
        'Look up London weather',
        'Look up the fixed weather for London.',
        weatherTool,
        { city: 'London' },
        { city: 'London', temperatureC: 14 },
        'London: 14 °C.',
    ),
    single(
        'tool-usage-weather-tokyo',
        'Look up Tokyo weather',
        'Look up the fixed weather for Tokyo.',
        weatherTool,
        { city: 'Tokyo' },
        { city: 'Tokyo', temperatureC: 27 },
        'Tokyo: 27 °C.',
    ),
    single(
        'tool-usage-weather-new-york',
        'Look up New York weather',
        'Look up the fixed weather for New York.',
        weatherTool,
        { city: 'New York' },
        { city: 'New York', temperatureC: 18 },
        'New York: 18 °C.',
    ),

    // Text tools cover lengths, word counts, and substring lookup results.
    single(
        'tool-usage-text-length-hello-world',
        'Measure a short string',
        'Measure the string "hello world" with the text length tool.',
        textLengthTool,
        { text: 'hello world' },
        { length: 11 },
        'Length: 11.',
    ),
    single(
        'tool-usage-word-count-four',
        'Count four words',
        'Count the words in "one two three four".',
        wordCountTool,
        { text: 'one two three four' },
        { count: 4 },
        'Word count: 4.',
    ),
    single(
        'tool-usage-find-text-present',
        'Find a present substring',
        'Find "beta" inside "alpha beta gamma" and report its index.',
        findTextTool,
        { text: 'alpha beta gamma', needle: 'beta' },
        { found: true, index: 6 },
        'Found at index 6.',
    ),
    single(
        'tool-usage-find-text-missing',
        'Find an absent substring',
        'Find "delta" inside "alpha beta gamma" and report whether it is present.',
        findTextTool,
        { text: 'alpha beta gamma', needle: 'delta' },
        { found: false, index: -1 },
        'Not found.',
    ),
    spec(
        'tool-usage-text-length-and-word-count',
        'Measure text twice',
        'Measure the length and word count of "one two three" with two tool calls.',
        'Medium',
        [textLengthTool, wordCountTool],
        [
            call('textLength', { text: 'one two three' }, { length: 13 }),
            call('wordCount', { text: 'one two three' }, { count: 3 }),
        ],
        'Length: 13; words: 3.',
    ),

    // Conversion tools return structured input/output objects with integer fixtures.
    single(
        'tool-usage-fahrenheit-freezing',
        'Convert freezing Fahrenheit',
        'Convert 32 degrees Fahrenheit to Celsius.',
        fahrenheitToCelsiusTool,
        { value: 32 },
        { fahrenheit: 32, celsius: 0 },
        '32 °F is 0 °C.',
    ),
    single(
        'tool-usage-celsius-25-to-fahrenheit',
        'Convert 25 Celsius',
        'Convert 25 degrees Celsius to Fahrenheit.',
        celsiusToFahrenheitTool,
        { value: 25 },
        { celsius: 25, fahrenheit: 77 },
        '25 °C is 77 °F.',
    ),
    single(
        'tool-usage-meters-to-centimeters',
        'Convert meters to centimeters',
        'Convert 3 meters to centimeters.',
        metersToCentimetersTool,
        { value: 3 },
        { meters: 3, centimeters: 300 },
        '3 meters is 300 centimeters.',
    ),
    single(
        'tool-usage-kilometers-to-meters',
        'Convert kilometers to meters',
        'Convert 4 kilometers to meters.',
        kilometersToMetersTool,
        { value: 4 },
        { kilometers: 4, meters: 4000 },
        '4 kilometers is 4000 meters.',
    ),

    // Dictionary records include arrays as well as scalar fields.
    single(
        'tool-usage-dictionary-serendipity',
        'Look up a dictionary entry',
        'Look up the dictionary term "serendipity" and report its definition.',
        dictionaryLookupTool,
        { term: 'serendipity' },
        {
            found: true,
            term: 'serendipity',
            definition: 'a happy discovery by chance',
            synonyms: ['luck', 'fortune'],
        },
        'Definition: a happy discovery by chance.',
    ),
    single(
        'tool-usage-dictionary-candid',
        'Look up another dictionary entry',
        'Look up the dictionary term "candid" and report its definition.',
        dictionaryLookupTool,
        { term: 'candid' },
        {
            found: true,
            term: 'candid',
            definition: 'honest and direct',
            synonyms: ['frank', 'open'],
        },
        'Definition: honest and direct.',
    ),

    // Personnel lookups exercise id-based object results with skill arrays.
    single(
        'tool-usage-record-ada',
        'Look up an Ada record',
        'Look up personnel record "ada" and report her name and team.',
        recordLookupTool,
        { id: 'ada' },
        { id: 'ada', name: 'Ada', team: 'compiler', skills: ['typescript', 'testing'] },
        'Ada | compiler.',
    ),
    single(
        'tool-usage-record-grace',
        'Look up a Grace record',
        'Look up personnel record "grace" and report her name and team.',
        recordLookupTool,
        { id: 'grace' },
        { id: 'grace', name: 'Grace', team: 'systems', skills: ['cobol', 'compilers'] },
        'Grace | systems.',
    ),

    // Array simulations verify aggregate objects and filtered array results.
    single(
        'tool-usage-array-summary',
        'Summarize an integer array',
        'Summarize the array [2, 4, 6, 8] with the array summary tool.',
        arraySummaryTool,
        { values: [2, 4, 6, 8] },
        { count: 4, total: 20, minimum: 2, maximum: 8 },
        'Count: 4; total: 20; minimum: 2; maximum: 8.',
    ),
    single(
        'tool-usage-even-values',
        'Filter even array values',
        'Filter the array [1, 2, 3, 4, 5, 6] and report only its even values.',
        evenValuesTool,
        { values: [1, 2, 3, 4, 5, 6] },
        { values: [2, 4, 6] },
        'Even values: 2, 4, 6.',
    ),
];

// Discovery sees only the category index; this local array is merged there as
// plain question definitions with stable IDs and the shared exact-trace grader.
export const additionalToolUsageQuestions: readonly TruthQuestionDefinition[] =
    additionalToolUsageSpecs.map((specification): TruthQuestionDefinition => ({
        id: specification.id,
        title: specification.title,
        prompt: promptFor(specification),
        difficulty: specification.difficulty,
        // One retry beyond the required sequence leaves room for a model to
        // correct itself; the grader still rejects every extra call.
        maxTurns: specification.calls.length + 3,
        tools: specification.tools,
        grader: simulatedToolGrader(specification.calls, specification.finalResponse),
    }));
