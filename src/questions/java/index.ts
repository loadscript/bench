import { categoryDescriptor, javaQuestions, questionPlugin } from '../shared';
import { javaAdditionQuestions } from './data';

// Keep the original known-answer tasks and append the local Java corpus.
const questions = [...javaQuestions(), ...javaAdditionQuestions()];
const plugin = questionPlugin(categoryDescriptor('java', 'Java', 'Known-answer Java code-comprehension questions; source is not executed. Function authoring requires a future real plugin evaluator.', 'Plugin evaluated', { order: 100, language: 'java', runtime: 'none' }), questions);
export const category = plugin;
export { questions };
export default plugin;
