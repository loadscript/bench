import { DEFAULT_TRUTH_CODE_TIMEOUT_MS } from './code-runtime';
import type {
    TruthCodeExecutionResult,
    TruthCodeRuntime,
    TruthCodeTest,
} from './types';

let nextWorkerId = 1;

/**
 * Create a fresh browser Web Worker for every evaluation and terminate it on
 * completion, error, or timeout. No worker is shared between model responses.
 */
export function executeWithWorker(
    source: string,
    functionName: string,
    tests: readonly TruthCodeTest[],
    timeoutMs = DEFAULT_TRUTH_CODE_TIMEOUT_MS,
): Promise<TruthCodeExecutionResult> {
    if (typeof Worker === 'undefined') {
        return Promise.reject(new Error('Web Worker code execution is unavailable in this environment.'));
    }

    return new Promise<TruthCodeExecutionResult>((resolve, reject) => {
        const id = nextWorkerId++;
        let worker: Worker;
        try {
            // Vite turns this URL into a module worker bundle. Keeping the
            // integration here avoids coupling task data to a runtime.
            worker = new Worker(new URL('./truth-worker.ts', import.meta.url), { type: 'module' });
        } catch (error) {
            reject(error instanceof Error ? error : new Error(String(error)));
            return;
        }

        let settled = false;
        const finish = (callback: () => void): void => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            worker.terminate();
            callback();
        };
        const timer = setTimeout(() => {
            finish(() => reject(new Error(`Code execution exceeded ${timeoutMs} ms and was terminated.`)));
        }, Math.max(1, timeoutMs));

        worker.onmessage = (event: MessageEvent<{ id: number; result?: TruthCodeExecutionResult; error?: string }>) => {
            if (!event.data || event.data.id !== id) return;
            finish(() => {
                if (event.data.error) reject(new Error(event.data.error));
                else if (event.data.result) resolve(event.data.result);
                else reject(new Error('The code worker returned no result.'));
            });
        };
        worker.onerror = (event: ErrorEvent) => {
            finish(() => reject(new Error(event.message || 'The code worker failed.')));
        };

        try {
            worker.postMessage({ id, source, functionName, tests, timeoutMs });
        } catch (error) {
            finish(() => reject(error instanceof Error ? error : new Error(String(error))));
        }
    });
}

/**
 * Default production runtime. A fresh Worker terminates on timeout, including
 * synchronous loops; injected local runtimes remain non-preemptive test aids.
 */
export function createWorkerTruthCodeRuntime(): TruthCodeRuntime {
    return { execute: executeWithWorker };
}
