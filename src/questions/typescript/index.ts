import { categoryDescriptor, questionPlugin, typescriptQuestions } from '../shared';

const questions = typescriptQuestions();
const plugin = questionPlugin(categoryDescriptor('typescript', 'TypeScript', 'JavaScript-compatible TypeScript function tasks; no type-checker claim.', 'Algorithms', { order: 70, language: 'typescript', runtime: 'typescript' }), questions);
export const category = plugin;
export { questions };
export default plugin;
