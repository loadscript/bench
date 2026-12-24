// dashboard/truth/audit.ts — deterministic, lossless JSON audit export.
import { AGENTIC_BENCHMARK_NAME } from '../../truth/branding';
import type { TruthTaskResult } from '../../truth/runner';
import type { TruthSuiteMetadata, TruthTask } from '../../truth/types';
import type { TruthCellState } from './types';

export const TRUTH_AUDIT_SCHEMA_VERSION = '1.0';

type UnknownRecord = Record<string, unknown>;

export interface TruthAuditInput {
    task: TruthTask;
    modelLabel: string;
    state: TruthCellState;
    /** Selected plugin ID; completed results also carry their own modelId. */
    modelId?: string;
    result?: TruthTaskResult;
    /** Dynamic suite metadata is omitted from the export's duplicated task list. */
    suite?: TruthSuiteMetadata;
}

export interface TruthAuditDocument {
    schemaVersion: string;
    benchmark: string;
    suite: UnknownRecord;
    model: UnknownRecord;
    question: UnknownRecord;
    result: unknown;
    verification: UnknownRecord;
}

const asRecord = (value: unknown): UnknownRecord | undefined =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as UnknownRecord)
        : undefined;

const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

/**
 * Convert values to JSON-safe data without dropping callbacks or repeated
 * aliases. Only the current ancestor chain is tracked, so a repeated toolCall
 * and toolTrace entry is exported twice rather than mislabeled as a cycle.
 */
export const toTruthAuditValue = (value: unknown): unknown => {
    const ancestors = new WeakSet<object>();

    const visit = (current: unknown): unknown => {
        if (current === undefined) return '[undefined]';
        if (current === null || typeof current === 'string' || typeof current === 'boolean') return current;
        if (typeof current === 'number') {
            return Number.isFinite(current) ? current : `[${String(current)}]`;
        }
        if (typeof current === 'bigint') return `[bigint: ${current.toString()}]`;
        if (typeof current === 'symbol') return `[symbol: ${String(current)}]`;
        if (typeof current === 'function') return Function.prototype.toString.call(current);
        if (typeof current !== 'object') return String(current);
        if (ancestors.has(current)) return '[Circular]';

        ancestors.add(current);
        try {
            if (current instanceof Date) {
                return Number.isNaN(current.getTime()) ? '[Invalid Date]' : current.toISOString();
            }
            if (Array.isArray(current)) return current.map((entry) => visit(entry));

            // Errors keep their non-enumerable diagnostics instead of becoming {}.
            if (current instanceof Error) {
                const errorRecord: UnknownRecord = {
                    name: current.name,
                    message: current.message,
                    ...(current.stack ? { stack: current.stack } : {}),
                };
                for (const key of Object.keys(current)) {
                    try {
                        errorRecord[key] = visit((current as unknown as UnknownRecord)[key]);
                    } catch (error) {
                        errorRecord[key] = `[Unserializable: ${errorMessage(error)}]`;
                    }
                }
                return errorRecord;
            }

            const output: UnknownRecord = {};
            for (const key of Object.keys(current)) {
                try {
                    output[key] = visit((current as UnknownRecord)[key]);
                } catch (error) {
                    // A throwing getter must not make the entire audit unavailable.
                    output[key] = `[Unserializable: ${errorMessage(error)}]`;
                }
            }
            return output;
        } catch (error) {
            return `[Unserializable: ${errorMessage(error)}]`;
        } finally {
            ancestors.delete(current);
        }
    };

    return visit(value);
};

const expectedAnswersFor = (grader: TruthTask['grader']): unknown => {
    if (typeof grader === 'function') return undefined;
    const record = asRecord(grader);
    if (!record) return undefined;
    if (Object.prototype.hasOwnProperty.call(record, 'expectedAnswers')) return record.expectedAnswers;
    if (Object.prototype.hasOwnProperty.call(record, 'answer')) return record.answer;
    if (record.type === 'coding' && Array.isArray(record.tests)) {
        // Coding graders expose one expected value per named test. The complete
        // test definitions remain in question.grader.tests for audit context.
        return record.tests.map((test) => asRecord(test)?.expected);
    }
    return undefined;
};

/** Build the coherent external-auditor document from underlying source objects. */
export const createTruthAudit = ({
    task,
    modelLabel,
    state,
    modelId,
    result,
    suite,
}: TruthAuditInput): TruthAuditDocument => {
    // Suite tasks are intentionally omitted: question below is the selected
    // source task, while suite retains dynamic counts/category provenance.
    const suiteMetadata: Partial<TruthSuiteMetadata> = suite ? { ...suite } : {};
    delete suiteMetadata.tasks;
    if (!suite) suiteMetadata.name = AGENTIC_BENCHMARK_NAME;

    const resolvedModelId = modelId ?? result?.modelId;
    const question: UnknownRecord = { ...task };
    const category = suite?.categories.find((entry) => entry.id === task.category);
    const taskSource = asRecord(task)?.sourcePath;
    const sourcePath = category?.sourcePath ?? (typeof taskSource === 'string' ? taskSource : undefined);
    if (sourcePath && question.source === undefined) {
        // The Vite discovery glob path identifies the exact plugin module and
        // therefore its directory without adding a second source registry.
        question.source = { pluginPath: sourcePath };
    }

    const resultRecord = asRecord(result);
    const recordedVerification = asRecord(resultRecord?.verification);
    const verification: UnknownRecord = { ...recordedVerification };
    verification.state = state;
    if (resultRecord && resultRecord.gradeDetail !== undefined) {
        verification.gradeDetail = resultRecord.gradeDetail;
    }
    if (resultRecord && resultRecord.gradingDetail !== undefined) {
        verification.gradingDetail = resultRecord.gradingDetail;
    }
    const expectedAnswers = expectedAnswersFor(task.grader);
    if (expectedAnswers !== undefined) verification.expectedAnswers = expectedAnswers;

    return {
        schemaVersion: TRUTH_AUDIT_SCHEMA_VERSION,
        benchmark: AGENTIC_BENCHMARK_NAME,
        suite: suiteMetadata as UnknownRecord,
        model: {
            ...(resolvedModelId !== undefined ? { id: resolvedModelId } : {}),
            label: modelLabel,
        },
        question,
        result: result ?? null,
        verification,
    };
};

/** Serialize the complete audit with stable indentation for clipboard review. */
export const serializeTruthAudit = (input: TruthAuditInput): string => {
    const serialized = JSON.stringify(toTruthAuditValue(createTruthAudit(input)), null, 2);
    if (serialized === undefined) throw new Error('The audit document could not be serialized.');
    return serialized;
};
