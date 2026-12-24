import { categoryDescriptor, codingQuestions, questionPlugin } from '../shared';

const questions = codingQuestions();
const plugin = questionPlugin(categoryDescriptor('coding', 'Coding', 'Language-neutral coding design and locally simulated tool-use tasks.', 'Original generated', { order: 50, runtime: 'none' }), questions);
export const category = plugin;
export { questions };
export default plugin;
