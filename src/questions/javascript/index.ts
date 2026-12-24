import { categoryDescriptor, javascriptQuestions, questionPlugin } from '../shared';

const questions = javascriptQuestions();
const plugin = questionPlugin(categoryDescriptor('javascript', 'JavaScript', 'JavaScript function generation with grader-only functional execution.', 'Algorithms', { order: 60, language: 'javascript', runtime: 'javascript' }), questions);
export const category = plugin;
export { questions };
export default plugin;
