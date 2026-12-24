// Public contracts for the plugin-discovered Truth-inspired task suite.
// Category and question identifiers are strings so drop-in plugins never need
// to renumber an existing central catalog.

/** Dynamic category identifier; bundled and injected plugins share this type. */
export type TruthCategory = string;

/** Stable, globally unique question identifier. */
export type TruthTaskId = string | number;


/** Difficulty is display metadata; token limits are handled by the runner. */
export type TruthDifficulty = 'Easy' | 'Medium' | 'Hard';

export type TruthAnswerLetter = 'A' | 'B' | 'C' | 'D';

export interface TruthMathGrader {
    type: 'math';
    /** Exact integer expected from a boxed expression or a whole plain integer. */
    answer: number;
}

export interface TruthScienceGrader {
    type: 'science';
    /** Correct choice letter; choices are also rendered in the prompt. */
    answer: TruthAnswerLetter;
    choices: readonly [string, string, string, string];
}

export interface TruthCodeTest {
    name: string;
    args: readonly unknown[];
    expected: unknown;
}

export interface TruthCodingGrader {
    type: 'coding';
    functionName: string;
    tests: readonly TruthCodeTest[];
    /** Display/execution hint. JavaScript-compatible TS uses the same tests. */
    language?: 'javascript' | 'typescript' | string;
    /** `executed` is used only by the JavaScript-compatible runtime. */
    execution?: 'executed' | 'plugin';
}

export type TruthJsonKind = 'string' | 'number' | 'boolean' | 'array' | 'object';

export interface TruthJsonField {
    key: string;
    kind: TruthJsonKind;
}

/** Constraints are data, so a task can be validated and inspected offline. */
export type TruthInstructionConstraint =
    | {
          type: 'contains';
          values: readonly string[];
          caseSensitive?: boolean;
          match?: 'word' | 'substring';
      }
    | {
          type: 'excludes';
          values: readonly string[];
          caseSensitive?: boolean;
          match?: 'word' | 'substring';
      }
    | {
          type: 'letterCase';
          case: 'upper' | 'lower';
      }
    | {
          type: 'wordCount';
          min: number;
          max: number;
      }
    | {
          type: 'paragraphCount';
          count: number;
      }
    | {
          type: 'bulletCount';
          count: number;
      }
    | {
          type: 'lineCount';
          count: number;
      }
    | {
          type: 'startsWith';
          text: string;
          caseSensitive?: boolean;
      }
    | {
          type: 'endsWith';
          text: string;
          caseSensitive?: boolean;
      }
    | {
          type: 'jsonShape';
          fields: readonly TruthJsonField[];
          allowAdditional?: boolean;
      }
    | {
          type: 'placeholder';
          token: string;
          replacement: string;
          template?: string;
      };

export interface TruthInstructionGrader {
    type: 'instruction';
    constraints: readonly TruthInstructionConstraint[];
}

export interface TruthTranscriptMessage {
    role: 'user' | 'assistant' | 'system' | 'tool';
    content: string;
    name?: string;
    toolCallId?: string;
}

export interface TruthToolTraceEntry {
    /** One-based model-call index within the question. */
    turn: number;
    name: string;
    /** Alias retained for consumers that call the tool field `tool`. */
    tool?: string;
    arguments: unknown;
    args?: unknown;
    result?: unknown;
    status: 'simulated' | 'error';
    error?: string;
}

export interface TruthTurnResult {
    /** One-based model-call index within the question. */
    turn: number;
    durationMs: number;
    response: string;
    reasoning?: string;
    completionTokens?: number;
    promptTokens?: number;
    finishReason?: string;
    toolName?: string;
}

export interface TruthGradeResult {
    status: 'correct' | 'incorrect';
    detail: string;
}

/** Full deterministic grading context; no LLM judge is involved. */
export interface TruthGradingContext {
    task: TruthTask;
    /** Normalized final answer for one-shot and multi-turn graders. */
    response: string;
    /** Alias of response for plugin graders; raw artifacts remain in turns/transcript. */
    finalResponse: string;
    transcript: readonly TruthTranscriptMessage[];
    toolTrace: readonly TruthToolTraceEntry[];
    /** Alias for toolTrace for plugin authors who prefer call-oriented naming. */
    toolCalls: readonly TruthToolTraceEntry[];
    turns: readonly TruthTurnResult[];
    runtime?: TruthCodeRuntimeInput;
}

export type TruthGradeFunction = (
    context: TruthGradingContext,
) => TruthGradeResult | boolean | Promise<TruthGradeResult | boolean>;

/** Plugin-owned deterministic grader. `evaluate` is accepted as an alias. */
export interface TruthCustomGrader {
    type: 'custom';
    grade?: TruthGradeFunction;
    evaluate?: TruthGradeFunction;
    /** Optional deterministic expected values retained for external audit export. */
    expectedAnswers?: unknown;
}

/** Exact-answer grader for reasoning questions and non-native languages. */
export interface TruthExactGrader {
    type: 'exact';
    answer: unknown;
    caseSensitive?: boolean;
    normalize?: 'trim' | 'lowercase' | 'none';
    /** Accept literal \\n separators only for explicitly multiline answers. */
    normalizeMultiline?: boolean;
}

export type TruthGrader =
    | TruthMathGrader
    | TruthCodingGrader
    | TruthScienceGrader
    | TruthInstructionGrader
    | TruthCustomGrader
    | TruthExactGrader
    | TruthGradeFunction;

/** A scripted user message appended after a non-tool assistant response. */
export interface TruthTaskTurnMessage {
    content?: string;
    /** `prompt` and `user` are convenient authoring aliases. */
    prompt?: string;
    user?: string;
    role?: 'user';
    /** Optional per-turn tools and caps; task-level tools remain the default. */
    tools?: readonly TruthTool[];
    maxToolCalls?: number;
    maxTurns?: number;
}

/** A scripted turn may be a message object or a concise string shorthand. */
export type TruthTaskTurn = TruthTaskTurnMessage | string;

export interface TruthToolSimulationContext {
    task: TruthTask;
    transcript: readonly TruthTranscriptMessage[];
    turn: number;
    signal?: AbortSignal;
}

export type TruthToolSimulator = (
    args: unknown,
    context: TruthToolSimulationContext,
) => unknown | Promise<unknown>;

/** A locally simulated tool. `result` is a static alternative to `simulate`. */
export interface TruthTool {
    name: string;
    description?: string;
    simulate?: TruthToolSimulator;
    /** Alias for simulate for small inline plugins. */
    handler?: TruthToolSimulator;
    execute?: TruthToolSimulator;
    result?: unknown;
    /** Optional argument-keyed deterministic result table. */
    results?: Readonly<Record<string, unknown>>;
}

interface TruthTaskBase {
    id: TruthTaskId;
    sectionLabel: string;
    title: string;
    prompt: string;
    difficulty: TruthDifficulty;
    category: TruthCategory;
    grader: TruthGrader;
    /** Optional scripted user turns following assistant responses. */
    turns?: readonly TruthTaskTurn[];
    /** Tools are always simulated locally by the execution harness. */
    tools?: readonly TruthTool[];
    /** Stable aliases for dashboard adapters and injected legacy tasks. */
    questionId?: string;
    ordinal?: number;
    /** Original numeric position for legacy lookup adapters only. */
    legacyId?: number;
    language?: string;
    execution?: 'executed' | 'plugin' | 'not-executed';
    /** Maximum model calls for a multi-turn question (including tool resumes). */
    maxTurns?: number;
    /** Explicit alias for maxTurns. */
    maxModelCalls?: number;
    /** Maximum locally simulated tool calls per question. */
    maxToolCalls?: number;
    /** Explicit marker for conversation flows with no scripted turns/tools. */
    multiTurn?: boolean;
}

export interface TruthMathTask extends TruthTaskBase {
    category: 'math';
    grader: TruthMathGrader;
}

export interface TruthCodingTask extends TruthTaskBase {
    category: string;
    grader: TruthCodingGrader;
}

export interface TruthScienceTask extends TruthTaskBase {
    category: 'science';
    grader: TruthScienceGrader;
}

export interface TruthInstructionTask extends TruthTaskBase {
    category: 'instruction' | 'instructions' | string;
    grader: TruthInstructionGrader;
}

/**
 * A normalized task. Specialized aliases above remain available to older
 * integrations, while this interface permits arbitrary plugin categories.
 */
export interface TruthTask extends TruthTaskBase {}

/** Raw plugin question shape; discovery fills IDs and display defaults. */
export interface TruthQuestionDefinition {
    id?: TruthTaskId | number;
    order?: number;
    sectionLabel?: string;
    title: string;
    prompt: string;
    difficulty?: TruthDifficulty;
    category?: TruthCategory;
    questionId?: string;
    ordinal?: number;
    legacyId?: number;
    grader?: TruthGrader | TruthGradeFunction;
    /** Shorthand for an exact-answer grader. */
    answer?: unknown;
    language?: string;
    execution?: 'executed' | 'plugin' | 'not-executed';
    turns?: readonly TruthTaskTurn[];
    tools?: readonly TruthTool[];
    maxTurns?: number;
    maxModelCalls?: number;
    maxToolCalls?: number;
    multiTurn?: boolean;
}

export interface TruthCategoryPlugin {
    id: TruthCategory;
    title: string;
    /** Stable display section used by the dashboard. */
    section: string;
    sectionLabel?: string;
    order: number;
    description?: string;
    sourceLabel?: string;
    language?: string;
    runtime?: 'javascript' | 'typescript' | 'none';
    questions: readonly TruthQuestionDefinition[];
}

export interface TruthCategoryMetadata {
    id: TruthCategory;
    /** Legacy alias for id; both always contain the same dynamic string. */
    category: TruthCategory;
    title: string;
    section: string;
    sectionLabel: string;
    order: number;
    sourceLabel: string;
    /** Originating Vite module path(s), including standalone drop-ins. */
    sourcePath?: string;
    /** Dynamic first/last IDs, not numeric suite ranges. */
    startId?: TruthTaskId;
    endId?: TruthTaskId;
    count: number;
    description: string;
    language?: string;
    runtime?: 'javascript' | 'typescript' | 'none';
}

export interface TruthSuiteMetadata {
    name: string;
    taskCount: number;
    /** Alias for integrations that use question-oriented terminology. */
    questionCount?: number;
    tasks: readonly TruthTask[];
    categories: readonly TruthCategoryMetadata[];
    provenance: string;
    officialTruth200: false;
    liveCodeBenchCompatible: false;
    comparableScores: false;
}

export interface TruthCodeTestResult {
    name: string;
    passed: boolean;
    /** JSON-safe diagnostic value; never used to decide correctness. */
    actual?: unknown;
    error?: string;
}

export interface TruthCodeExecutionResult {
    functionFound: boolean;
    results: readonly TruthCodeTestResult[];
    error?: string;
}

/** Injectable execution boundary used by deterministic tests and runners. */
export type TruthCodeExecutor = (
    source: string,
    functionName: string,
    tests: readonly TruthCodeTest[],
    timeoutMs?: number,
) => Promise<TruthCodeExecutionResult>;

export interface TruthCodeRuntime {
    execute: TruthCodeExecutor;
}

/** Accept either a runtime object or a bare executor function. */
export type TruthCodeRuntimeInput = TruthCodeRuntime | TruthCodeExecutor;

export interface TruthValidationResult {
    valid: boolean;
    errors: readonly string[];
}
