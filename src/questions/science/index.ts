import { categoryDescriptor, questionPlugin, scienceQuestions } from '../shared';

const questions = scienceQuestions();
const plugin = questionPlugin(categoryDescriptor('science', 'Science', 'Original introductory four-choice science questions; not GPQA rows and not GPQA-level.', 'Original generated', { order: 30, section: 'Science · Original four-choice', sectionLabel: 'Science · Original four-choice' }), questions);
export const category = plugin;
export { questions };
export default plugin;
