import { categoryDescriptor, codingQuestions, questionPlugin } from '../shared';
import { codingContentQuestions } from './content';

// Preserve the original tool/design questions and append language-neutral
// reasoning content while leaving the shared category adapter untouched.
const questions = [...codingQuestions(), ...codingContentQuestions()];
const plugin = questionPlugin(categoryDescriptor('coding', 'Coding', 'Language-neutral coding design and locally simulated tool-use tasks.', 'Original generated', { order: 50, runtime: 'none' }), questions);
export const category = plugin;
export { questions };
export default plugin;
