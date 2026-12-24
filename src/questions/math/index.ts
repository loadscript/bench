import { categoryDescriptor, mathQuestions, questionPlugin } from '../shared';

const questions = mathQuestions();
const plugin = questionPlugin(categoryDescriptor('math', 'Math', 'Integer-answer arithmetic, algebra, number theory, and combinatorics.', 'AIME-style', { order: 10 }), questions);
export const category = plugin;
export { questions };
export default plugin;
