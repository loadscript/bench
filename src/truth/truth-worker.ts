import { executeCodeSuite } from './code-runtime';

// The worker receives one self-contained evaluation request. The parent owns
// termination, so even a synchronous infinite loop cannot strand this worker.
interface TruthWorkerRequest {
    id: number;
    source: string;
    functionName: string;
    tests: readonly import('./types').TruthCodeTest[];
    timeoutMs?: number;
}

interface TruthWorkerScope {
    onmessage: ((event: MessageEvent<TruthWorkerRequest>) => void) | null;
    postMessage: (message: unknown) => void;
}

const scope = self as unknown as TruthWorkerScope;
scope.onmessage = (event) => {
    const request = event.data;
    void executeCodeSuite(
        request.source,
        request.functionName,
        request.tests,
        request.timeoutMs,
    ).then((result) => {
        scope.postMessage({ id: request.id, result });
    }).catch((error: unknown) => {
        scope.postMessage({
            id: request.id,
            error: error instanceof Error ? error.message : String(error),
        });
    });
};
