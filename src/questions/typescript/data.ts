import { exactAnswerGrader } from '../shared';
import type { TruthDifficulty, TruthQuestionDefinition } from '../../truth/types';

interface TypeScriptKnownAnswerSpec {
    id: string;
    title: string;
    source: string;
    answer: string;
    question: string;
    answerFormat: string;
    difficulty?: TruthDifficulty;
}

// These additions are deliberately known-answer tasks. The five legacy
// functional tasks remain in shared.ts and are the only executed TypeScript
// plugin questions; this table never claims a type checker or TS runtime.
export const typescriptAdditionSpecs: readonly TypeScriptKnownAnswerSpec[] = [
    // Optional chaining and nullish fallback semantics.
    {
        id: 'typescript-optional-chain-fallback',
        title: 'TypeScript optional chain fallback',
        difficulty: 'Easy',
        source: `type User = { profile?: { name: string } };
const user: User = {};
const result = user.profile?.name ?? "guest";`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '"guest"',
    },
    {
        id: 'typescript-nullish-zero',
        title: 'TypeScript nullish zero',
        difficulty: 'Easy',
        source: `const count = 0;
const result = count ?? 7;`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '0',
    },
    // Array iteration and reduction.
    {
        id: 'typescript-even-map-filter',
        title: 'TypeScript even map filter',
        difficulty: 'Medium',
        source: `const values: number[] = [1, 2, 3, 4, 5];
const result = values
    .filter((value) => value % 2 === 0)
    .map((value) => value * 3);`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[6,12]',
    },
    {
        id: 'typescript-reduce-even-sum',
        title: 'TypeScript reduce even sum',
        difficulty: 'Medium',
        source: `const result = [2, 4, 6, 8].reduce(
    (total, value) => value % 2 === 0 ? total + value : total,
    0,
);`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '20',
    },
    // Copying and destructuring.
    {
        id: 'typescript-spread-copy',
        title: 'TypeScript spread copy',
        difficulty: 'Medium',
        source: `const original = [1, 2, 3];
const copy = [...original, 4];
original.push(5);
const result = copy;`,
        question: 'What exact value does `result` contain after the mutation?',
        answerFormat: 'compact JSON',
        answer: '[1,2,3,4]',
    },
    {
        id: 'typescript-destructuring-default',
        title: 'TypeScript destructuring default',
        difficulty: 'Medium',
        source: `const input: { a?: number; b?: number } = { a: 0 };
const { a = 4, b } = input;
const result = [a, b ?? 9];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[0,9]',
    },
    {
        id: 'typescript-nested-destructuring',
        title: 'TypeScript nested destructuring',
        difficulty: 'Medium',
        source: `const input: { user?: { name?: string } } = {};
const { user: { name = "unknown" } = {} } = input;
const result = name;`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '"unknown"',
    },
    // Function parameters, closures, and recursion.
    {
        id: 'typescript-rest-join',
        title: 'TypeScript rest join',
        difficulty: 'Easy',
        source: `function join(prefix: string, ...parts: string[]) {
    return [prefix, ...parts].join("-");
}
const result = join("x", "a", "b");`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '"x-a-b"',
    },
    {
        id: 'typescript-closure-counter',
        title: 'TypeScript closure counter',
        difficulty: 'Medium',
        source: `function makeCounter() {
    let value = 0;
    return () => ++value;
}
const next = makeCounter();
next();
const result = next();`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '2',
    },
    {
        id: 'typescript-recursive-fibonacci',
        title: 'TypeScript recursive Fibonacci',
        difficulty: 'Medium',
        source: `function fibonacci(n: number): number {
    if (n < 2) return n;
    return fibonacci(n - 1) + fibonacci(n - 2);
}
const result = fibonacci(6);`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '8',
    },
    // Errors, equality, and conversions.
    {
        id: 'typescript-json-parse-error',
        title: 'TypeScript JSON parse error',
        difficulty: 'Medium',
        source: `let result = "unchanged";
try {
    JSON.parse("{bad}");
} catch (error) {
    result = error instanceof SyntaxError ? "syntax" : "other";
}`,
        question: 'What exact value does `result` contain after the catch block?',
        answerFormat: 'compact JSON',
        answer: '"syntax"',
    },
    {
        id: 'typescript-strict-equality-matrix',
        title: 'TypeScript strict equality matrix',
        difficulty: 'Medium',
        source: `const numberValue: unknown = 1;
const stringValue: unknown = "1";
const nullValue: unknown = null;
const undefinedValue: unknown = undefined;
const result = [
    numberValue == stringValue,
    numberValue === stringValue,
    nullValue == undefinedValue,
    nullValue === undefinedValue,
];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[true,false,true,false]',
    },
    {
        id: 'typescript-number-conversions',
        title: 'TypeScript number conversions',
        difficulty: 'Medium',
        source: `const result = [
    Number("12"),
    parseInt("12px", 10),
    Number(""),
    Boolean("false"),
];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[12,12,0,true]',
    },
    // Strings and iteration control flow.
    {
        id: 'typescript-string-normalization',
        title: 'TypeScript string normalization',
        difficulty: 'Easy',
        source: `const result = "  Abc  ".trim().toLowerCase().replace("b", "X");`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '"aXc"',
    },
    {
        id: 'typescript-template-literal',
        title: 'TypeScript template literal',
        difficulty: 'Easy',
        source: `const name = "Ada";
const result = \`Hello, \${name.toUpperCase()}!\`;`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '"Hello, ADA!"',
    },
    {
        id: 'typescript-for-of-continue',
        title: 'TypeScript for-of continue',
        difficulty: 'Medium',
        source: `const result = [];
for (const value of [1, 2, 3]) {
    if (value === 2) continue;
    result.push(value * value);
}`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[1,9]',
    },
    // Object keys, spreads, and deletion.
    {
        id: 'typescript-computed-keys',
        title: 'TypeScript computed keys',
        difficulty: 'Medium',
        source: `const key = "b";
const object: Record<string, number> = { ["a"]: 1, [key]: 2, a: 3 };
const result = [object.a, object.b];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[3,2]',
    },
    {
        id: 'typescript-object-spread-delete',
        title: 'TypeScript object spread delete',
        difficulty: 'Medium',
        source: `const base = { a: 1, b: 2 };
const object: { a?: number; b: number; c: number } = { ...base, b: 3, c: 4 };
delete object.a;
const result = [object.b, object.c, "a" in object];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[3,4,false]',
    },
    // Map and Set collection semantics.
    {
        id: 'typescript-map-update',
        title: 'TypeScript map update',
        difficulty: 'Medium',
        source: `const map = new Map<string, number>([["a", 1], ["b", 2]]);
map.set("a", 3);
map.delete("b");
const result = [map.get("a"), map.size];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[3,1]',
    },
    {
        id: 'typescript-set-unique',
        title: 'TypeScript Set unique values',
        difficulty: 'Easy',
        source: `const result = [...new Set([1, 2, 1, 3, 2])];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON in insertion order',
        answer: '[1,2,3]',
    },
    // Compile-time type relationships, stated without running a checker.
    {
        id: 'typescript-generic-identity-type',
        title: 'TypeScript generic identity type',
        difficulty: 'Medium',
        source: `function identity<T>(value: T): T { return value; }
const result = identity<number[]>([1, 2]);`,
        question: 'What is the exact declared type of `result`?',
        answerFormat: 'the exact TypeScript type syntax',
        answer: 'number[]',
    },
    {
        id: 'typescript-tuple-element-type',
        title: 'TypeScript tuple element type',
        difficulty: 'Medium',
        source: `const pair: [string, number] = ["x", 2];
const result = pair[0];`,
        question: 'What is the exact declared type of `result`?',
        answerFormat: 'the exact TypeScript type syntax',
        answer: 'string',
    },
    {
        id: 'typescript-union-return-type',
        title: 'TypeScript union return type',
        difficulty: 'Medium',
        source: `function choose(flag: boolean): string | number {
    return flag ? "yes" : 1;
}
const result = choose(true);`,
        question: 'What is the exact declared return type of `choose`, and therefore the declared type of `result`?',
        answerFormat: 'the exact TypeScript type syntax',
        answer: 'string | number',
    },
    // TypeScript-only runtime constructs, still answered by reasoning.
    {
        id: 'typescript-numeric-enum',
        title: 'TypeScript numeric enum',
        difficulty: 'Easy',
        source: `enum Direction { Up, Down }
const result = [Direction.Up, Direction.Down];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[0,1]',
    },
    {
        id: 'typescript-class-counter',
        title: 'TypeScript class counter',
        difficulty: 'Medium',
        source: `class Counter {
    private value = 1;
    increment() { return ++this.value; }
}
const counter = new Counter();
const result = [counter.increment(), counter.increment()];`,
        question: 'What exact value does `result` contain?',
        answerFormat: 'compact JSON',
        answer: '[2,3]',
    },
];

export const typescriptAdditionQuestions = (): TruthQuestionDefinition[] =>
    typescriptAdditionSpecs.map((spec) => ({
        id: spec.id,
        title: spec.title,
        prompt: `\`\`\`typescript\n${spec.source}\n\`\`\`\n\n${spec.question}\n\nReply with only ${spec.answerFormat}. No TypeScript compiler or runtime is invoked; this is known-answer reasoning.`,
        difficulty: spec.difficulty ?? 'Easy',
        answer: spec.answer,
        execution: 'plugin',
        grader: { ...exactAnswerGrader(spec.answer), normalize: 'trim' as const },
    }));
