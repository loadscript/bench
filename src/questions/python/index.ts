import { categoryDescriptor, pythonQuestions, questionPlugin } from '../shared';
import { pythonAdditionQuestions } from './data';

// Keep the original known-answer tasks and append the local Python corpus.
const questions = [...pythonQuestions(), ...pythonAdditionQuestions()];
const plugin = questionPlugin(categoryDescriptor('python', 'Python', 'Known-answer Python code-comprehension questions; source is not executed. Function authoring requires a future real plugin evaluator.', 'Plugin evaluated', { order: 80, language: 'python', runtime: 'none' }), questions);
export const category = plugin;
export { questions };
export default plugin;
