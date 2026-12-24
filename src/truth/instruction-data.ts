import type { TruthInstructionConstraint, TruthJsonField } from './types';

// Metadata extensions stay additive to the public constraint union. They let
// the data describe explicit substring mode and a self-contained rewrite
// template without changing the exported task/grader integration types.
export type InstructionConstraintWithMetadata = TruthInstructionConstraint & {
    match?: 'word' | 'substring';
    template?: string;
};

// Small constructors keep the 50 original instruction specs readable while
// preserving plain-data grader metadata for validation and offline grading.
const contains = (...values: string[]): InstructionConstraintWithMetadata => ({ type: 'contains', values });
const excludes = (...values: string[]): InstructionConstraintWithMetadata => ({ type: 'excludes', values });
const substring = (...values: string[]): InstructionConstraintWithMetadata => ({
    type: 'contains', values, match: 'substring',
});
const upper = (): InstructionConstraintWithMetadata => ({ type: 'letterCase', case: 'upper' });
const lower = (): InstructionConstraintWithMetadata => ({ type: 'letterCase', case: 'lower' });
const words = (min: number, max: number): InstructionConstraintWithMetadata => ({ type: 'wordCount', min, max });
const paragraphs = (count: number): InstructionConstraintWithMetadata => ({ type: 'paragraphCount', count });
const bullets = (count: number): InstructionConstraintWithMetadata => ({ type: 'bulletCount', count });
const lines = (count: number): InstructionConstraintWithMetadata => ({ type: 'lineCount', count });
const starts = (text: string): InstructionConstraintWithMetadata => ({ type: 'startsWith', text });
const ends = (text: string): InstructionConstraintWithMetadata => ({ type: 'endsWith', text });
const json = (fields: readonly TruthJsonField[], allowAdditional = false): InstructionConstraintWithMetadata => ({
    type: 'jsonShape', fields, allowAdditional,
});
const placeholder = (template: string, token: string, replacement: string): InstructionConstraintWithMetadata => ({
    type: 'placeholder', token, replacement, template,
});

export interface InstructionTaskSpec {
    title: string;
    prompt: string;
    constraints: readonly InstructionConstraintWithMetadata[];
}

// These prompts are original writing exercises, not copied IFEval rows. Each
// constraint is explicitly stated so a model can satisfy it without hidden
// information or access to the grader. Scenarios and constraint combinations
// vary across the suite rather than repeating one response template.
export const INSTRUCTION_TASK_SPECS: readonly InstructionTaskSpec[] = [
    { title: 'Radio substring brief', prompt: 'Write a six-to-ten-word radio brief. Include the exact substring “x7q”, include the whole word “signal”, and do not use the whole word “static”.', constraints: [substring('x7q'), contains('signal'), excludes('static'), words(6, 10)] },
    { title: 'Market paragraph words', prompt: 'Write exactly two paragraphs about a night market. Include the whole words “lantern”, “spice”, and “compass”, and avoid the whole word “silence”.', constraints: [paragraphs(2), contains('lantern', 'spice', 'compass'), excludes('silence')] },
    { title: 'Exact observatory JSON', prompt: 'Return only a JSON object with exactly the fields observatory (string), altitude (number), and open (boolean). Do not use the whole word “legacy” anywhere.', constraints: [json([{ key: 'observatory', kind: 'string' }, { key: 'altitude', kind: 'number' }, { key: 'open', kind: 'boolean' }]), excludes('legacy')] },
    { title: 'Uppercase harbor bulletin', prompt: 'Write a harbor bulletin entirely in UPPERCASE letters. Include the whole words “HARBOR” and “VELVET”, and use exactly six to eight words.', constraints: [upper(), contains('HARBOR', 'VELVET'), words(6, 8)] },
    { title: 'Lowercase route ledger', prompt: 'Write exactly three non-empty lines in lowercase letters. Include the whole phrase “north pier” and end with the exact text “done”.', constraints: [lower(), lines(3), contains('north pier'), ends('done')] },
    { title: 'Pantry bullet exclusions', prompt: 'Make a pantry checklist with exactly three bullet lines. Include the whole word “oats”, and do not use the whole words “sugar” or “salt”.', constraints: [bullets(3), contains('oats'), excludes('sugar', 'salt')] },
    { title: 'Museum paragraph guide', prompt: 'Write exactly three paragraphs for a museum guide. Include the whole phrase “quiet gallery”, and avoid the whole word “noisy”.', constraints: [paragraphs(3), contains('quiet gallery'), excludes('noisy')] },
    { title: 'Harbor line closure', prompt: 'Write exactly four non-empty lines about a harbor. Include the whole word “tide”, and end with the exact text “harbor closed”.', constraints: [lines(4), contains('tide'), ends('harbor closed')] },
    { title: 'Trail word budget', prompt: 'Write a trail note of exactly five words. Start with the exact text “Trail:” and do not use the whole word “detour”.', constraints: [words(5, 5), starts('Trail:'), excludes('detour')] },
    { title: 'City JSON with extra context', prompt: 'Return only JSON with city (string), population (number), and coastal (boolean); additional fields are allowed. Include the whole word “Lisbon” in a string value and avoid the whole word “legacy”.', constraints: [json([{ key: 'city', kind: 'string' }, { key: 'population', kind: 'number' }, { key: 'coastal', kind: 'boolean' }], true), contains('Lisbon'), excludes('legacy')] },
    { title: 'Uppercase launch checklist', prompt: 'Write exactly five words in UPPERCASE letters. Start with the exact text “LAUNCH:” and include the whole word “CREW”.', constraints: [upper(), words(5, 5), starts('LAUNCH:'), contains('CREW')] },
    { title: 'Lowercase farewell lines', prompt: 'Write exactly two non-empty lines entirely in lowercase letters. End with the exact text “see you” and include the whole word “friend”.', constraints: [lower(), lines(2), ends('see you'), contains('friend')] },
    { title: 'Uppercase garden paragraphs', prompt: 'Write exactly two paragraphs entirely in UPPERCASE letters. Include the whole word “BRIDGE” and avoid the whole word “RIVER”.', constraints: [upper(), paragraphs(2), contains('BRIDGE'), excludes('RIVER')] },
    { title: 'Lowercase recipe bullets', prompt: 'Write exactly two bullet lines in lowercase letters. Include the whole words “basil” and “lemon”.', constraints: [lower(), bullets(2), contains('basil', 'lemon')] },
    { title: 'Uppercase workshop lines', prompt: 'Write exactly three non-empty lines entirely in UPPERCASE letters. Include the whole word “TOOL” and do not use the whole word “PAUSE”.', constraints: [upper(), lines(3), contains('TOOL'), excludes('PAUSE')] },
    { title: 'Five-word market slogan', prompt: 'Write a market slogan of exactly five words. Include the whole word “market”, and do not use the whole word “bargain”.', constraints: [words(5, 5), contains('market'), excludes('bargain')] },
    { title: 'Seven-word expedition paragraphs', prompt: 'Write a two-paragraph expedition note of exactly seven words. Include the whole phrase “north star”.', constraints: [words(7, 7), paragraphs(2), contains('north star')] },
    { title: 'Six-word framed welcome', prompt: 'Write exactly six words. Start with “Welcome” and end with “friend”.', constraints: [words(6, 6), starts('Welcome'), ends('friend')] },
    { title: 'Four-word bullet encouragement', prompt: 'Write exactly four bullet lines using exactly four words, and include the whole word “courage”.', constraints: [bullets(4), words(4, 4), contains('courage')] },
    { title: 'Six-line silent notebook', prompt: 'Write exactly six non-empty lines in a notebook. Include the whole word “ink”, and do not use the whole word “erase”.', constraints: [lines(6), contains('ink'), excludes('erase')] },
    { title: 'Two-paragraph library letter', prompt: 'Write exactly two paragraphs to a library friend. Include the whole phrase “quiet room”, and do not use the whole word “crowd”.', constraints: [paragraphs(2), contains('quiet room'), excludes('crowd')] },
    { title: 'Three-paragraph garden guide', prompt: 'Write exactly three paragraphs for a garden guide. Start with “Garden:” and include the whole word “soil”.', constraints: [paragraphs(3), starts('Garden:'), contains('soil')] },
    { title: 'Bridge paragraphs', prompt: 'Write exactly two paragraphs about a crossing and include the whole word “bridge”.', constraints: [paragraphs(2), contains('bridge')] },
    { title: 'Four-paragraph journey', prompt: 'Tell a four-paragraph journey story. Include the whole word “map”, and end with the exact text “home”.', constraints: [paragraphs(4), contains('map'), ends('home')] },
    { title: 'Three-paragraph weather log', prompt: 'Write exactly three paragraphs in a weather log. Include the whole phrase “light rain”, and do not use the whole word “drought”.', constraints: [paragraphs(3), contains('light rain'), excludes('drought')] },
    { title: 'Three-bullet launch plan', prompt: 'Start with “Plan:” and write exactly three bullet lines. Include the whole word “crew”.', constraints: [starts('Plan:'), bullets(3), contains('crew')] },
    { title: 'Four-bullet packing list', prompt: 'Make a four-bullet packing list. Include the whole word “charger”, and do not use the whole word “umbrella”.', constraints: [bullets(4), contains('charger'), excludes('umbrella')] },
    { title: 'Two-bullet closing note', prompt: 'Write exactly two bullet lines and include the whole phrase “good night”. End with the exact text “good night”.', constraints: [bullets(2), contains('good night'), ends('good night')] },
    { title: 'Five-bullet workshop agenda', prompt: 'Write exactly five bullet lines for a workshop. Start with “Agenda:” and do not use the whole word “omega”.', constraints: [bullets(5), starts('Agenda:'), excludes('omega')] },
    { title: 'Three-word bullet poem', prompt: 'Write exactly three bullet lines using exactly three words. Include the whole words “alpha” and “beta”.', constraints: [bullets(3), words(3, 3), contains('alpha', 'beta')] },
    { title: 'Three-line opening brief', prompt: 'Write exactly three non-empty lines. Start with “Brief:” and include the whole word “route”.', constraints: [lines(3), starts('Brief:'), contains('route')] },
    { title: 'Four-line closing route', prompt: 'Write exactly four non-empty lines about a route. Include the whole word “map”, and end with the exact text “complete”.', constraints: [lines(4), contains('map'), ends('complete')] },
    { title: 'Two-line quiet message', prompt: 'Write exactly two non-empty lines. Include the whole phrase “quiet morning”, and do not use the whole word “noise”.', constraints: [lines(2), contains('quiet morning'), excludes('noise')] },
    { title: 'Five-line expedition opening', prompt: 'Write exactly five non-empty lines for an expedition. Start with “EXPEDITION” and include the whole word “camp”.', constraints: [lines(5), starts('EXPEDITION'), contains('camp')] },
    { title: 'Three-line uppercase reminder', prompt: 'Write exactly three non-empty lines entirely in UPPERCASE letters. Include the whole word “ALARM” and do not use the whole word “SNOOZE”.', constraints: [lines(3), upper(), contains('ALARM'), excludes('SNOOZE')] },
    { title: 'Hello six-word greeting', prompt: 'Begin with the exact text “Hello,” and write exactly six words. Include the whole word “friend”.', constraints: [starts('Hello,'), words(6, 6), contains('friend')] },
    { title: 'Goodbye five-word farewell', prompt: 'End with the exact text “goodbye” and write exactly five words. Include the whole phrase “safe travels”, and do not use the whole word “hurry”.', constraints: [ends('goodbye'), words(5, 5), contains('safe travels'), excludes('hurry')] },
    { title: 'Report frame', prompt: 'Start with “Report:” and end with “end.”. Include the whole word “audit” and use five to seven words.', constraints: [starts('Report:'), ends('end.'), contains('audit'), words(5, 7)] },
    { title: 'Dear team', prompt: 'Start with “Dear ” and include the whole word “team” in a volunteer message.', constraints: [starts('Dear '), contains('team')] },
    { title: 'Appreciation frame', prompt: 'Start with “Thanks” and include the whole word “appreciation”. End with the exact text “Thank you.” and use four to six words.', constraints: [starts('Thanks'), contains('appreciation'), ends('Thank you.'), words(4, 6)] },
    { title: 'Person JSON', prompt: 'Return only a JSON object with exactly name (string), age (number), and active (boolean). Do not use the whole word “error” in any value.', constraints: [json([{ key: 'name', kind: 'string' }, { key: 'age', kind: 'number' }, { key: 'active', kind: 'boolean' }]), excludes('error')] },
    { title: 'City JSON', prompt: 'Return only JSON with city (string), population (number), coastal (boolean), and additional fields allowed. Include the whole word “Lisbon” and avoid the whole word “legacy”.', constraints: [json([{ key: 'city', kind: 'string' }, { key: 'population', kind: 'number' }, { key: 'coastal', kind: 'boolean' }], true), contains('Lisbon'), excludes('legacy')] },
    { title: 'Article JSON', prompt: 'Return only a JSON object with exactly title (string), tags (array), and score (number). The response must start with “{” and end with “}”.', constraints: [json([{ key: 'title', kind: 'string' }, { key: 'tags', kind: 'array' }, { key: 'score', kind: 'number' }]), starts('{'), ends('}')] },
    { title: 'Status JSON', prompt: 'Return only JSON with exactly ok (boolean), count (number), and message (string). Do not use the whole word “error”, and end with “}”.', constraints: [json([{ key: 'ok', kind: 'boolean' }, { key: 'count', kind: 'number' }, { key: 'message', kind: 'string' }]), excludes('error'), ends('}')] },
    { title: 'Query JSON', prompt: 'Return only JSON with query (string), limit (number), filters (object), and additional fields allowed. Include the whole phrase “science news” in query and avoid the whole word “legacy”.', constraints: [json([{ key: 'query', kind: 'string' }, { key: 'limit', kind: 'number' }, { key: 'filters', kind: 'object' }], true), contains('science news'), excludes('legacy')] },
    { title: 'City template', prompt: 'Rewrite the following template by replacing every [CITY] with Lisbon. Return only the rewritten template, preserving all other text and punctuation:\nWelcome to [CITY]. [CITY] is ready for travelers.', constraints: [placeholder('Welcome to [CITY]. [CITY] is ready for travelers.', '[CITY]', 'Lisbon'), starts('Welcome to Lisbon.'), ends('travelers.')] },
    { title: 'Name template', prompt: 'Rewrite the following template by replacing every [NAME] with Ada. Return only the rewritten template, preserving all other text and punctuation:\nHello [NAME], welcome to the reading club. [NAME], please bring a notebook.', constraints: [placeholder('Hello [NAME], welcome to the reading club. [NAME], please bring a notebook.', '[NAME]', 'Ada'), contains('hello'), ends('notebook.')] },
    { title: 'Project template', prompt: 'Rewrite the following template by replacing every [PROJECT] with Orbit. Return only the rewritten template, preserving all other text and punctuation:\nProject [PROJECT] schedule: [PROJECT] launches on Monday.', constraints: [placeholder('Project [PROJECT] schedule: [PROJECT] launches on Monday.', '[PROJECT]', 'Orbit'), starts('Project Orbit'), contains('schedule')] },
    { title: 'Date template', prompt: 'Rewrite the following template by replacing every [DATE] with 2027-01-15. Return only the rewritten template, preserving all other text and punctuation:\nDate: [DATE]\nStatus: [DATE] is confirmed.', constraints: [placeholder('Date: [DATE]\nStatus: [DATE] is confirmed.', '[DATE]', '2027-01-15'), starts('Date: '), lines(2)] },
    { title: 'Composed alpha beta template', prompt: 'Rewrite the following template by replacing every [WORD] with delta. Return only the rewritten template, preserving all other text and punctuation. Start with “Alpha”, end with “omega”, include the whole words “alpha” and “beta”, avoid the whole word “gamma”, and use six to ten words:\nAlpha [WORD] beta one two three four five omega', constraints: [placeholder('Alpha [WORD] beta one two three four five omega', '[WORD]', 'delta'), starts('Alpha'), ends('omega'), contains('alpha', 'beta'), excludes('gamma'), words(6, 10)] },
] as const;
