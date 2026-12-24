import { categoryDescriptor, questionPlugin, rustQuestions } from '../shared';

const questions = rustQuestions();
const plugin = questionPlugin(categoryDescriptor('rust', 'Rust', 'Known-answer Rust code-comprehension questions; source is not executed. Function authoring requires a future real plugin evaluator.', 'Plugin evaluated', { order: 90, language: 'rust', runtime: 'none' }), questions);
export const category = plugin;
export { questions };
export default plugin;
