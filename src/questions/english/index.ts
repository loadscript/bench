import { categoryDescriptor, englishQuestions, questionPlugin } from '../shared';
import { englishContentQuestions } from './content';

// Retain the original four questions and append the stable, authored English
// content set without changing shared adapters or discovery registration.
const questions = [...englishQuestions(), ...englishContentQuestions()];
const plugin = questionPlugin(categoryDescriptor('english', 'English', 'Deterministic spelling, grammar, vocabulary, and precision checks.', 'Original generated', { order: 20 }), questions);
export const category = plugin;
export { questions };
export default plugin;
