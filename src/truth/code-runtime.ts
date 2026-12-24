import type {
    TruthCodeExecutionResult,
    TruthCodeRuntime,
    TruthCodeTest,
    TruthCodeTestResult,
} from './types';

export const DEFAULT_TRUTH_CODE_TIMEOUT_MS = 2500;

// TS fences are accepted as wrappers for JavaScript-compatible function bodies;
// the offline executor intentionally does not require a TypeScript compiler.
const JAVASCRIPT_LANGUAGES = new Set(['js', 'javascript', 'ts', 'typescript']);
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

// Function-scope evaluation cannot parse ES module export declarations. Remove
// only the declaration markers; the named function/constant remains in scope.
const normalizeCodeSource = (source: string): string => source
    .replace(/^\s*export\s+default\s+(?=(?:async\s+)?function\b|class\b)/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '')
    .replace(/^\s*export\s*\{[^}]*\}\s*;?\s*$/gm, '');

/** Extract the final fenced block, optionally restricted to one language. */
export function extractLastCodeBlock(response: string, requestedLanguage?: string): string | undefined {
    if (typeof response !== 'string') return undefined;
    const fenceMarkers = [...response.matchAll(/```/g)];
    // An unmatched final fence must not fall back to an earlier valid block.
    if (fenceMarkers.length % 2 !== 0) return undefined;
    const fences = [...response.matchAll(/```([^\r\n`]*)\r?\n([\s\S]*?)```/g)];
    const last = fences[fences.length - 1];
    if (!last) return undefined;
    const language = last[1].trim().toLowerCase();
    const requested = requestedLanguage?.trim().toLowerCase();
    const aliases: Record<string, readonly string[]> = {
        javascript: ['js', 'javascript'],
        typescript: ['ts', 'typescript'],
        python: ['py', 'python'],
        rust: ['rs', 'rust'],
        java: ['java'],
    };
    const accepted = requested
        ? aliases[requested] ?? [requested]
        : [...JAVASCRIPT_LANGUAGES];
    if (!accepted.includes(language)) return undefined;
    return last[2];
}

/** Language-specific extraction used by plugin graders and external runtimes. */
export function extractLanguageCodeBlock(response: string, language: string): string | undefined {
    return extractLastCodeBlock(response, language);
}

/** Deep equality for the JSON-like values used by grader-only functional tests. */
export function truthDeepEqual(actual: unknown, expected: unknown): boolean {
    if (Object.is(actual, expected)) return true;
    if (typeof actual !== typeof expected || actual === null || expected === null) return false;
    if (Array.isArray(actual) || Array.isArray(expected)) {
        if (!Array.isArray(actual) || !Array.isArray(expected) || actual.length !== expected.length) return false;
        return actual.every((value, index) => truthDeepEqual(value, expected[index]));
    }
    if (typeof actual === 'object' && typeof expected === 'object') {
        if (Object.prototype.toString.call(actual) !== '[object Object]'
            || Object.prototype.toString.call(expected) !== '[object Object]') return false;
        const actualObject = actual as Record<string, unknown>;
        const expectedObject = expected as Record<string, unknown>;
        const actualKeys = Object.keys(actualObject).sort();
        const expectedKeys = Object.keys(expectedObject).sort();
        if (actualKeys.length !== expectedKeys.length) return false;
        return actualKeys.every((key, index) =>
            key === expectedKeys[index] && truthDeepEqual(actualObject[key], expectedObject[key]),
        );
    }
    return false;
}

/** Clone test inputs so stateful functions cannot contaminate later grades. */
export function cloneCodeValue<T>(value: T, seen = new WeakMap<object, unknown>()): T {
    if (value === null || typeof value !== 'object') return value;
    const object = value as unknown as object;
    if (seen.has(object)) return seen.get(object) as T;
    if (Array.isArray(value)) {
        const copy: unknown[] = [];
        seen.set(object, copy);
        for (const item of value) copy.push(cloneCodeValue(item, seen));
        return copy as T;
    }
    const copy: Record<string, unknown> = {};
    seen.set(object, copy);
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        copy[key] = cloneCodeValue(item, seen);
    }
    return copy as T;
}

/** Convert diagnostics to structured-clone-safe values without affecting grading. */
export function codeDiagnosticValue(value: unknown, seen = new WeakSet<object>()): unknown {
    if (value === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof value)) return value;
    if (typeof value === 'bigint') return value.toString();
    if (typeof value === 'function' || typeof value === 'symbol') return String(value);
    if (typeof value !== 'object') return String(value);
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    if (Array.isArray(value)) return value.map((item) => codeDiagnosticValue(item, seen));
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        result[key] = codeDiagnosticValue(item, seen);
    }
    return result;
}

const blockedNetwork = (): never => {
    throw new Error('Network access is disabled during code evaluation.');
};

/**
 * Execute a function in an isolated Function scope for deterministic tests.
 * Promise deadlines cannot preempt a synchronous infinite loop because the
 * local runtime shares the caller's event loop. Production uses the default
 * browser Worker runtime, which can terminate the execution thread on timeout.
 */
export async function executeCodeSuite(
    source: string,
    functionName: string,
    tests: readonly TruthCodeTest[],
    timeoutMs = DEFAULT_TRUTH_CODE_TIMEOUT_MS,
): Promise<TruthCodeExecutionResult> {
    if (!IDENTIFIER.test(functionName)) {
        return { functionFound: false, results: [], error: `Invalid function name: ${functionName}` };
    }

    // Shadow network globals as well as globalThis/self so both bare fetch and
    // globalThis.fetch are blocked where practical. This is best-effort
    // isolation, not a security boundary.
    const isolatedGlobal = new Proxy(globalThis, {
        get(target, key, receiver) {
            if (['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'require'].includes(String(key))) {
                return blockedNetwork;
            }
            if (key === 'globalThis' || key === 'self') return receiver;
            if (key === 'window' || key === 'document' || key === 'process') return undefined;
            return Reflect.get(target, key, receiver);
        },
    });
    let candidate: unknown;
    const moduleExports: { exports: unknown } = { exports: {} };
    try {
        const factory = new Function(
            'fetch',
            'XMLHttpRequest',
            'WebSocket',
            'EventSource',
            'importScripts',
            'globalThis',
            'self',
            'window',
            'document',
            'require',
            'module',
            'exports',
            `"use strict";\n${normalizeCodeSource(source)}\nreturn typeof ${functionName} === 'function' ? ${functionName} : undefined;`,
        ) as (
            fetch: unknown,
            xhr: unknown,
            socket: unknown,
            events: unknown,
            imports: unknown,
            global: unknown,
            self: unknown,
            window: unknown,
            document: unknown,
            require: unknown,
            module: unknown,
            exports: unknown,
        ) => unknown;
        candidate = factory(
            blockedNetwork,
            blockedNetwork,
            blockedNetwork,
            blockedNetwork,
            blockedNetwork,
            isolatedGlobal,
            isolatedGlobal,
            undefined,
            undefined,
            blockedNetwork,
            moduleExports,
            moduleExports.exports,
        );
    } catch (error) {
        return {
            functionFound: false,
            results: [],
            error: `Code could not be evaluated: ${error instanceof Error ? error.message : String(error)}`,
        };
    }
    if (typeof candidate !== 'function') {
        const exported = moduleExports.exports;
        if (typeof exported === 'function') {
            candidate = exported;
        } else if (exported !== null && typeof exported === 'object' && functionName in exported) {
            candidate = (exported as Record<string, unknown>)[functionName];
        }
    }
    if (typeof candidate !== 'function') {
        return { functionFound: false, results: [], error: `Function ${functionName} was not defined.` };
    }

    const results: TruthCodeTestResult[] = [];
    const deadline = Date.now() + Math.max(1, timeoutMs);
    for (const test of tests) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
            return { functionFound: true, results, error: 'Code execution timed out.' };
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
            const invocation = Promise.resolve().then(() =>
                (candidate as (...args: readonly unknown[]) => unknown)(...cloneCodeValue(test.args)),
            );
            const actual = await Promise.race([
                invocation,
                new Promise<never>((_, reject) => {
                    timer = setTimeout(() => reject(new Error(`Test “${test.name}” timed out.`)), remaining);
                }),
            ]);
            const passed = truthDeepEqual(actual, test.expected);
            results.push({
                name: test.name,
                passed,
                actual: codeDiagnosticValue(actual),
                ...(passed ? {} : { error: `Expected ${JSON.stringify(test.expected)}.` }),
            });
        } catch (error) {
            results.push({
                name: test.name,
                passed: false,
                error: error instanceof Error ? error.message : String(error),
            });
            if (Date.now() >= deadline) {
                return { functionFound: true, results, error: 'Code execution timed out.' };
            }
        } finally {
            if (timer !== undefined) clearTimeout(timer);
        }
    }
    return { functionFound: true, results };
}

/**
 * Deterministic test-only runtime; it is non-preemptive and is not a production
 * timeout boundary. Use createWorkerTruthCodeRuntime for Worker termination.
 */
export function createLocalTruthCodeRuntime(): TruthCodeRuntime {
    return {
        execute: (source, functionName, tests, timeoutMs) =>
            executeCodeSuite(source, functionName, tests, timeoutMs),
    };
}
