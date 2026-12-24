import { categoryDescriptor, instructionQuestions, questionPlugin } from '../shared';

const questions = instructionQuestions();
const plugin = questionPlugin(categoryDescriptor('instructions', 'Instructions', 'Composable deterministic instruction-following constraints.', 'IFEval-style', { order: 40 }), questions);
export const category = plugin;
export { questions };
export default plugin;
