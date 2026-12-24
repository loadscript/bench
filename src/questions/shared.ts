// Shared adapters keep the original deterministic data while exposing the
// plugin contract. Non-native languages never claim native execution.
import { CODING_TASK_SPECS } from '../truth/coding-data';
import { INSTRUCTION_TASK_SPECS } from '../truth/instruction-data';
import { MATH_TASK_SPECS } from '../truth/math-data';
import { SCIENCE_TASK_SPECS } from '../truth/science-data';
import { truthDeepEqual } from '../truth/code-runtime';
import type {
    TruthCategoryPlugin,
    TruthCustomGrader,
    TruthDifficulty,
    TruthQuestionDefinition,
    TruthTool,
} from '../truth/types';

export type CategoryDescriptor = Omit<TruthCategoryPlugin, 'questions'>;

export const questionPlugin = (
    category: CategoryDescriptor,
    questions: readonly TruthQuestionDefinition[],
): TruthCategoryPlugin => ({ ...category, questions });

export const categoryDescriptor = (
    id: string,
    label: string,
    description: string,
    sourceLabel: string,
    options: Partial<CategoryDescriptor> = {},
): CategoryDescriptor => ({
    id,
    title: label,
    section: options.section ?? `${label} · ${sourceLabel}`,
    sectionLabel: options.sectionLabel ?? `${label} · ${sourceLabel}`,
    description,
    sourceLabel,
    order: options.order ?? 1000,
    ...(options.language ? { language: options.language } : {}),
    ...(options.runtime ? { runtime: options.runtime } : {}),
});

/** Slugs make IDs independent of array position when a plugin is edited. */
export const questionId = (category: string, title: string | number): string =>
    typeof title === 'number'
        ? `${category}-${String(title + 1).padStart(3, '0')}`
        : `${category}-${title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')}`;

// Small authoring aliases keep inline plugins concise while the corpus
// adapters above remain the canonical migrated-question source.
export const defineQuestionCategory = <T extends TruthCategoryPlugin>(plugin: T): T => plugin;
export const defineQuestions = <T extends readonly TruthQuestionDefinition[]>(questions: T): T => questions;
export const exactAnswerGrader = (answer: unknown) => ({ type: 'exact' as const, answer });

// Opt in only for known-answer programs that print multiple lines. The grader
// canonicalizes line endings and the documented literal \\n escape without
// collapsing any other whitespace or changing ordinary exact-answer grading.
export const exactMultilineAnswerGrader = (answer: unknown) => ({
    ...exactAnswerGrader(answer),
    normalize: 'trim' as const,
    normalizeMultiline: true as const,
});

export const mathQuestions = (): TruthQuestionDefinition[] =>
    MATH_TASK_SPECS.map((spec) => ({
        id: questionId('math', spec.title),
        legacyId: MATH_TASK_SPECS.indexOf(spec) + 1,
        title: spec.title,
        prompt: `${spec.prompt}\n\nFinish with the integer in the last \\boxed{...} marker.`,
        difficulty: spec.difficulty,
        grader: { type: 'math' as const, answer: spec.answer },
    }));

export const scienceQuestions = (): TruthQuestionDefinition[] =>
    SCIENCE_TASK_SPECS.map((spec) => {
        const choices = spec.choices.map((choice, index) => `${String.fromCharCode(65 + index)}. ${choice}`);
        return {
            id: questionId('science', spec.title),
            legacyId: SCIENCE_TASK_SPECS.indexOf(spec) + 101,
            title: spec.title,
            prompt: `${spec.question}\n\n${choices.join('\n')}\n\nChoose one option and finish with “Answer: A”, “Answer: B”, “Answer: C”, or “Answer: D”.`,
            difficulty: spec.difficulty,
            grader: { type: 'science' as const, answer: spec.answer, choices: spec.choices },
        };
    });

export const instructionQuestions = (): TruthQuestionDefinition[] =>
    INSTRUCTION_TASK_SPECS.map((spec, index) => ({
        id: questionId('instructions', spec.title),
        legacyId: index + 151,
        title: spec.title,
        prompt: spec.prompt,
        difficulty: (index < 25 ? 'Easy' : index < 40 ? 'Medium' : 'Hard') as TruthDifficulty,
        grader: { type: 'instruction' as const, constraints: spec.constraints },
    }));

export const javascriptQuestions = (): TruthQuestionDefinition[] =>
    CODING_TASK_SPECS.map((spec, index) => ({
        id: questionId('javascript', spec.title),
        legacyId: index + 51,
        title: spec.title,
        prompt: spec.prompt,
        // Preserve the audited reasoning bands without using numeric IDs.
        difficulty: (CODING_TASK_SPECS.indexOf(spec) < 12 ? 'Easy' : CODING_TASK_SPECS.indexOf(spec) < 27 ? 'Medium' : 'Hard') as TruthDifficulty,
        grader: {
            type: 'coding' as const,
            functionName: spec.functionName,
            tests: spec.tests,
            language: 'javascript' as const,
        },
    }));

/** TypeScript tasks use the JS-compatible subset; no type-checker is claimed. */
export const typescriptQuestions = (): TruthQuestionDefinition[] =>
    CODING_TASK_SPECS.slice(0, 5).map((spec) => ({
        id: questionId('typescript', spec.title),
        title: spec.title,
        prompt: `${spec.prompt.replace(/JavaScript/gi, 'TypeScript')}\n\nUse JavaScript-compatible TypeScript syntax; no type checker is run.`,
        difficulty: 'Easy' as const,
        grader: {
            type: 'coding' as const,
            functionName: spec.functionName,
            tests: spec.tests,
            language: 'typescript' as const,
        },
    }));

export interface ExpectedSimulatedToolCall {
    name: string;
    arguments: unknown;
    result: unknown;
}

const displayJson = (value: unknown): string => JSON.stringify(value) ?? String(value);

/**
 * Require the complete ordered tool exchange, not merely a same-named call.
 * Exact argument/result comparisons reject wrong-argument retries and extra calls.
 */
export const simulatedToolGrader = (
    expectedCalls: readonly ExpectedSimulatedToolCall[],
    finalResponse: string,
): TruthCustomGrader => ({
    type: 'custom',
    // Function closures do not survive JSON serialization. Keep the exact
    // expected exchange beside the callback so audit export can verify it.
    expectedAnswers: { finalResponse, toolCalls: expectedCalls },
    grade: (context) => {
        // Accept either public trace alias when a plugin invokes its grader directly.
        const trace = context.toolTrace?.length
            ? context.toolTrace
            : (context.toolCalls ?? []);
        const response = context.response || context.finalResponse || '';
        if (response.trim() !== finalResponse) {
            return {
                status: 'incorrect',
                detail: `Expected final response “${finalResponse}”, received “${response.trim()}”.`,
            };
        }
        const valid = trace.length === expectedCalls.length && expectedCalls.every((expected, index) => {
            const actual = trace[index];
            const actualName = actual?.name || actual?.tool;
            const actualArguments = actual?.arguments !== undefined ? actual.arguments : actual?.args;
            return actualName === expected.name
                && actual?.status === 'simulated'
                && truthDeepEqual(actualArguments, expected.arguments)
                && truthDeepEqual(actual?.result, expected.result);
        });
        if (!valid) {
            const sequence = expectedCalls
                .map((call) => `${call.name} arguments ${displayJson(call.arguments)} → result ${displayJson(call.result)}`)
                .join('; ');
            return {
                status: 'incorrect',
                detail: `Expected exactly ${expectedCalls.length} simulated tool call(s): ${sequence}. Received ${trace.length} call(s).`,
            };
        }
        return {
            status: 'correct',
            detail: `Verified ${expectedCalls.length} exact simulated tool call(s) and the final response.`,
        };
    },
});

const calculator: TruthTool = {
    name: 'calculator',
    simulate: (args) => {
        const values = args as { a?: unknown; b?: unknown };
        return { value: Number(values.a) + Number(values.b) };
    },
};

/** Language-neutral coding and locally simulated tool-use questions. */
export const codingQuestions = (): TruthQuestionDefinition[] => [
    {
        id: 'coding-tool-add',
        title: 'Tool-assisted addition',
        prompt: 'Use the calculator tool to add 19 and 23. Reply with the tool JSON, then report the result.',
        difficulty: 'Easy',
        answer: '42',
        tools: [calculator],
        maxTurns: 4,
        grader: simulatedToolGrader([
            { name: 'calculator', arguments: { a: 19, b: 23 }, result: { value: 42 } },
        ], '42'),
    },
    {
        id: 'coding-design-review',
        title: 'Coding design review',
        prompt: 'Return exactly: pure-function design',
        difficulty: 'Easy',
        answer: 'pure-function design',
        grader: { type: 'exact' as const, answer: 'pure-function design' },
    },
];

const englishAnswers = [
    ['Which word is spelled correctly: meticulous, meticuous, meticous?', 'meticulous', 'english-meticulous-spelling'],
    ['Choose the correct possessive pronoun: their, there, they\'re.', 'their', 'english-correct-possessive-pronoun'],
    ['Which word means a distinct section of writing?', 'paragraph', 'english-writing-section'],
    ['Choose the conjunctive adverb that means consequently.', 'Therefore', 'english-conjunctive-adverb'],
] as const;

export const englishQuestions = (): TruthQuestionDefinition[] =>
    englishAnswers.map(([prompt, answer, id], index) => ({
        id,
        title: `English precision ${index + 1}`,
        prompt: `${prompt}\n\nReturn only the correct word.`,
        difficulty: 'Easy' as const,
        answer,
        grader: { type: 'exact' as const, answer, caseSensitive: false },
    }));

interface KnownAnswerLanguageSpec {
    id: string;
    title: string;
    source: string;
    answer: string;
}

/** Known-answer comprehension uses exact output grading, never source substrings. */
const knownAnswerLanguageQuestions = (
    language: 'python' | 'rust' | 'java',
    specs: readonly KnownAnswerLanguageSpec[],
): TruthQuestionDefinition[] =>
    specs.map((spec) => ({
        id: spec.id,
        title: spec.title,
        prompt: `\`\`\`${language}\n${spec.source}\n\`\`\`\n\nWhat exact output does this program produce? Return only the output, with no code fence or explanation. This is known-answer reasoning; ${language} is not executed.`,
        difficulty: 'Easy',
        answer: spec.answer,
        execution: 'plugin',
        grader: { type: 'exact' as const, answer: spec.answer, normalize: 'trim' },
    }));

export const pythonQuestions = (): TruthQuestionDefinition[] =>
    knownAnswerLanguageQuestions('python', [
        {
            id: 'python-double-output',
            title: 'Python double',
            source: 'def double(value):\n    return value * 2\nprint(double(4))',
            answer: '8',
        },
        {
            id: 'python-greet-output',
            title: 'Python greet',
            source: 'def greet(name):\n    return "Hello, " + name\nprint(greet("Ada"))',
            answer: 'Hello, Ada',
        },
        {
            id: 'python-total-output',
            title: 'Python total',
            source: 'def total(values):\n    return sum(values)\nprint(total([1, 2, 3, 4]))',
            answer: '10',
        },
    ]);

export const rustQuestions = (): TruthQuestionDefinition[] =>
    knownAnswerLanguageQuestions('rust', [
        {
            id: 'rust-double-output',
            title: 'Rust double',
            source: 'fn double(value: i32) -> i32 { value * 2 }\nfn main() { println!("{}", double(6)); }',
            answer: '12',
        },
        {
            id: 'rust-greet-output',
            title: 'Rust greet',
            source: 'fn greet(name: &str) -> String { format!("Hello, {}", name) }\nfn main() { println!("{}", greet("Ada")); }',
            answer: 'Hello, Ada',
        },
    ]);

export const javaQuestions = (): TruthQuestionDefinition[] =>
    knownAnswerLanguageQuestions('java', [
        {
            id: 'java-double-output',
            title: 'Java double',
            source: 'class Demo {\n    static int double(int value) { return value * 2; }\n    public static void main(String[] args) { System.out.println(double(5)); }\n}',
            answer: '10',
        },
        {
            id: 'java-greet-output',
            title: 'Java greet',
            source: 'class Demo {\n    static String greet(String name) { return "Hello, " + name; }\n    public static void main(String[] args) { System.out.println(greet("Ada")); }\n}',
            answer: 'Hello, Ada',
        },
    ]);
