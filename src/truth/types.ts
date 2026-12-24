// Public contracts for the original, offline Truth-inspired task suite.
// The suite is intentionally not the upstream Truth 200 data pack.

/** The four disjoint task ranges used by the generated suite. */
export type TruthCategory = 'math' | 'coding' | 'science' | 'instruction';

/** Difficulty is display metadata; token limits are handled by the runner. */
export type TruthDifficulty = 'Easy' | 'Medium' | 'Hard';

export type TruthAnswerLetter = 'A' | 'B' | 'C' | 'D';

export interface TruthMathGrader {
    type: 'math';
    /** Exact integer expected from the final \boxed{...} expression. */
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
      }
    | {
          type: 'excludes';
          values: readonly string[];
          caseSensitive?: boolean;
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
      };

export interface TruthInstructionGrader {
    type: 'instruction';
    constraints: readonly TruthInstructionConstraint[];
}

export type TruthGrader =
    | TruthMathGrader
    | TruthCodingGrader
    | TruthScienceGrader
    | TruthInstructionGrader;

interface TruthTaskBase {
    id: number;
    sectionLabel: string;
    title: string;
    prompt: string;
    difficulty: TruthDifficulty;
}

export interface TruthMathTask extends TruthTaskBase {
    category: 'math';
    grader: TruthMathGrader;
}

export interface TruthCodingTask extends TruthTaskBase {
    category: 'coding';
    grader: TruthCodingGrader;
}

export interface TruthScienceTask extends TruthTaskBase {
    category: 'science';
    grader: TruthScienceGrader;
}

export interface TruthInstructionTask extends TruthTaskBase {
    category: 'instruction';
    grader: TruthInstructionGrader;
}

/** Discriminated task union: category and grader.type agree at runtime. */
export type TruthTask =
    | TruthMathTask
    | TruthCodingTask
    | TruthScienceTask
    | TruthInstructionTask;

export interface TruthCategoryMetadata {
    category: TruthCategory;
    sectionLabel: string;
    // GPQA-style remains accepted for external legacy adapters; bundled raw
    // metadata uses Original generated instead of claiming GPQA provenance.
    sourceLabel: 'AIME-style' | 'Algorithms' | 'GPQA-style' | 'Original generated' | 'IFEval-style';
    startId: number;
    endId: number;
    count: number;
    description: string;
}

export interface TruthSuiteMetadata {
    name: string;
    taskCount: 200;
    tasks: readonly TruthTask[];
    categories: readonly TruthCategoryMetadata[];
    provenance: string;
    officialTruth200: false;
    liveCodeBenchCompatible: false;
    comparableScores: false;
}

export interface TruthGradeResult {
    status: 'correct' | 'incorrect';
    detail: string;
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
