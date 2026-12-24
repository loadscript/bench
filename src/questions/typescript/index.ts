import { categoryDescriptor, questionPlugin, typescriptQuestions } from '../shared';
import { typescriptAdditionQuestions } from './data';

// Preserve the five executable JavaScript-compatible tasks and append the
// local known-answer type/behavior corpus without changing legacy IDs.
const questions = [...typescriptQuestions(), ...typescriptAdditionQuestions()];
const plugin = questionPlugin(categoryDescriptor('typescript', 'TypeScript', 'JavaScript-compatible executable function tasks plus known-answer type and behavior questions; no type checker is run.', 'Algorithms', { order: 70, language: 'typescript', runtime: 'typescript' }), questions);
export const category = plugin;
export { questions };
export default plugin;
