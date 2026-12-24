# Question plugins

## Discovery and authoring

`src/truth/discovery.ts` eagerly discovers two literal Vite globs:

- `src/questions/*/index.ts` — a category plugin. Export a default category or a named `category`/`plugin` export.
- `src/questions/*/*.question.ts` — optional standalone question drop-ins. Export a default/named `question`, a question object, or an array of questions. The containing folder supplies the category when no category plugin exists.

A category has a stable string `id`, display `title`, `section`, deterministic numeric `order`, optional `language`/`runtime` metadata, and any number of `questions`. No central registration edit is needed. IDs are stable strings such as `math-arithmetic-blend` and `javascript-add-two-numbers`; discovery fills missing IDs and rejects duplicate category/question IDs. New and standalone questions should supply an explicit stable string `id` that does not depend on array position or title, so insertion/reordering cannot rename them. Tool Usage and the non-native known-answer questions use explicit IDs. The migrated Math/Science/Instructions/JavaScript/TypeScript corpora intentionally retain their legacy title/position-derived IDs for compatibility; this is the documented legacy exception. English and newly authored standalone questions use explicit stable IDs. Category order is sorted by `order` and then ID. Authored question order is retained unless questions provide an explicit `order`.

When a category module also exports a distinct named `questions` array, discovery reconciles those validated entries with the category before final unique-ID validation; new entries are retained and duplicate IDs reject the plugin instead of dropping either copy. Re-exporting the category's own array, or the same question object in another array, is deduplicated by identity; repeated entries within a named array and different definitions with the same ID still produce the actionable duplicate error. If multiple category exports are present, a separate named questions array is rejected as ambiguous rather than assigned arbitrarily. Standalone `*.question.ts` question arrays retain their existing fallback-category behavior.

Use `defineQuestionCategory`, `defineQuestions`, `questionId`, and `exactAnswerGrader` from `src/questions` for concise plugins. A question keeps `title`, `prompt`, `difficulty`, and a `grader`; `answer` is shorthand for an exact grader. The bundled default suite is integration-tested to contain at least 30 questions in every shipped category. Custom or injected plugin suites retain arbitrary counts—including one-question categories—and discovery/normalization globals never impose a minimum. Suite totals and category denominators are always derived from the discovered tasks rather than a fixed total.

## Graders and evaluators

A grader can be a math, science, instruction, coding, exact, or custom grader. Exact answers may be strings, numbers, booleans, arrays, or JSON objects. A custom grader is `{ type: "custom", grade(context) }` (or `evaluate`); it may be synchronous or asynchronous and returns `{ status: "correct" | "incorrect", detail }` or a boolean. The context contains `response`/`finalResponse`, the complete `transcript`, `toolTrace`/`toolCalls`, per-call `turns`, and the task. There is never an LLM judge. Add a new evaluator by exporting that deterministic function from the category plugin; no runner edit is required.

## Multi-turn and textual tools

Set `turns` to an array of subsequent user messages (`{ content: "..." }`; `prompt` and `user` are aliases, and a string is also accepted). Set `tools` to locally simulated tool definitions. `maxTurns` (or `maxModelCalls`) caps model calls per question; `maxToolCalls` caps simulated calls, including per-turn overrides. The default model-call cap is 16. A task with scripted turns, tools, a cap, or `multiTurn: true` uses `generateConversation` with the complete message history on every call. Providers without that method produce an explicit execution error instead of losing history. Runner options also accept `maxTurns`, `maxToolCalls`, and an external `AbortSignal`.

The model emits a textual JSON tool call as a raw object or one JSON/tool fence:

```json
{"tool":"weather","arguments":{"city":"Paris"}}
```

`name` plus `arguments`, `args`, or `input` is also accepted. The harness appends the assistant output, then a user message containing `{"tool":"weather","result":{...}}`. The tool's `simulate`/`handler`/`execute` function, `results` table, or static `result` determines that JSON result locally. The next model call resumes the same question. Scripted user turns are appended after non-tool assistant responses. Malformed JSON, unknown tools, and simulator failures become incorrect results with actionable details; they do not crash the suite. Cancellation is checked between calls and after asynchronous simulation, and late promises cannot emit results after Stop.

The offline demo transport recognizes the bundled weather/add/calculator prompts as deterministic fixture behavior: it emits the required JSON call, resumes from the runner's local tool-result message, and uses that simulated result in its final answer. This is demo fixture behavior, not model intelligence. Prompt token estimates include the complete conversation history.

Results retain the final `response` and `reasoning`, aggregate token usage, and include optional `transcript`, `turns`, `turnDurationsMs`, and `toolTrace`. `durationMs` is sampled after grading and therefore covers all turns, simulations, and grading. Runner `onModelStart(modelId)` and `onModelComplete(modelId, elapsedMs)` callbacks expose actual per-model wall time.

## Adding languages and honest execution

Add a folder such as `src/questions/kotlin/index.ts` with a category descriptor and questions. Set `language: "kotlin"` and `runtime: "none"` when no native executor exists. JavaScript uses the existing grader-only functional-test runtime and Worker adapter. TypeScript remains limited to its documented JavaScript-compatible executable subset unless an actual typechecker is added; full native TypeScript compilation is not claimed. Python, Rust, and Java seed questions are known-answer code-comprehension/output questions graded by exact normalized answers. They are evaluated by reasoning about the supplied source, not native execution. Python/Rust/Java function-authoring tasks require a real plugin evaluator in the future; no source-substring structural grader is exposed for those categories. A correct non-native grade must never be described as native program execution. Authors can supply a real executor adapter for another language, but a regex or exact code-string comparison must not be represented as arbitrary program execution. No network judge, browser subprocess, or native runtime dependency is introduced.
