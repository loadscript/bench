import { categoryDescriptor, englishQuestions, questionPlugin } from '../shared';

const questions = englishQuestions();
const plugin = questionPlugin(categoryDescriptor('english', 'English', 'Deterministic spelling, grammar, vocabulary, and precision checks.', 'Original generated', { order: 20 }), questions);
export const category = plugin;
export { questions };
export default plugin;
