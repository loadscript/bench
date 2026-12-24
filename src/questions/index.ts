// Plugin authoring helpers. Category index files are discovered eagerly by
// src/truth/discovery.ts; this barrel intentionally does not register them.
export { defineQuestionCategory, defineQuestions, exactAnswerGrader, questionId } from './shared';
export type {
    TruthCategoryPlugin,
    TruthQuestionDefinition,
    TruthTaskTurn,
    TruthTool,
} from '../truth/types';
export * from './catalog';
