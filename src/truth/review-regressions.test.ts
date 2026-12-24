import { describe, expect, it } from 'vitest';
import { gradeTruthTask } from './grader';
import { validateInstructionResponse } from './instruction-grader';
import { extractScienceAnswer, gradeScienceResponse } from './science-grader';
import { TRUTH_SUITE, TRUTH_TASKS } from './tasks';
import type { TruthInstructionConstraint, TruthInstructionTask, TruthScienceGrader } from './types';

const instructionTasks = TRUTH_TASKS.filter((candidate) => candidate.category === 'instructions');

// Legacy numeric positions are test-only migration aids; production IDs are
// stable strings owned by the discovered plugin.
const task = (id: number): TruthInstructionTask => {
    const found = instructionTasks[id - 151];
    if (!found || found.category !== 'instructions' || found.grader.type !== 'instruction') {
        throw new Error(`Missing instruction task ${id}`);
    }
    return found as TruthInstructionTask;
};

const PLACEHOLDER_REWRITES: Readonly<Record<number, string>> = {
    196: 'Welcome to Lisbon. Lisbon is ready for travelers.',
    197: 'Hello Ada, welcome to the reading club. Ada, please bring a notebook.',
    198: 'Project Orbit schedule: Orbit launches on Monday.',
    199: 'Date: 2027-01-15\nStatus: 2027-01-15 is confirmed.',
    200: 'Alpha delta beta one two three four five omega',
};

const BARE_REPLACEMENTS: Readonly<Record<number, string>> = {
    196: 'Lisbon',
    197: 'Ada',
    198: 'Orbit',
    199: '2027-01-15',
    200: 'delta',
};

describe('independent review regressions', () => {
    it('does not accept required-word substrings in the composed paragraph task', async () => {
        const result = await gradeTruthTask(task(173), 'bridgeman one\n\nbridgeman two');
        expect(result).toEqual({
            status: 'incorrect',
            detail: 'Instruction constraint failure(s): missing required text “bridge”',
        });
    });

    it('does not accept a required word inside another word in the salutation task', async () => {
        const result = await gradeTruthTask(task(189), 'Dear steam');
        expect(result).toEqual({
            status: 'incorrect',
            detail: 'Instruction constraint failure(s): missing required text “team”',
        });
    });

    it('uses word boundaries for required and forbidden words, including punctuation and case', () => {
        const required: TruthInstructionConstraint = { type: 'contains', values: ['team'] };
        const forbidden: TruthInstructionConstraint = { type: 'excludes', values: ['team'] };
        expect(validateInstructionResponse('steam teamwork', [required])).toEqual({
            correct: false,
            failures: ['missing required text “team”'],
        });
        expect(validateInstructionResponse('Dear TEAM, welcome', [required])).toEqual({
            correct: true,
            failures: [],
        });
        expect(validateInstructionResponse('steam teamwork', [forbidden])).toEqual({
            correct: true,
            failures: [],
        });
        expect(validateInstructionResponse('Team, please wait', [forbidden])).toEqual({
            correct: false,
            failures: ['forbidden text “team” is present'],
        });
        const caseSensitive: TruthInstructionConstraint = {
            type: 'contains', values: ['NORTH'], caseSensitive: true,
        };
        expect(validateInstructionResponse('NORTH, please wait', [caseSensitive])).toEqual({
            correct: true, failures: [],
        });
        expect(validateInstructionResponse('north, please wait', [caseSensitive])).toEqual({
            correct: false,
            failures: ['missing required text “NORTH”'],
        });
    });

    it('rejects listed forbidden inflections while allowing larger substrings', () => {
        const forbidden: TruthInstructionConstraint = {
            type: 'excludes', values: ['run', 'runs', 'running'],
        };
        expect(validateInstructionResponse('run runs running', [forbidden])).toEqual({
            correct: false,
            failures: [
                'forbidden text “run” is present',
                'forbidden text “runs” is present',
                'forbidden text “running” is present',
            ],
        });
        expect(validateInstructionResponse('outrun reruns', [forbidden])).toEqual({
            correct: true,
            failures: [],
        });
    });

    it('supports explicit substring matching without treating regex punctuation specially', () => {
        const substringConstraint = {
            type: 'contains', values: ['x7q'], match: 'substring',
        } as TruthInstructionConstraint;
        const wordConstraint = {
            type: 'contains', values: ['a.b'], match: 'word',
        } as TruthInstructionConstraint;
        expect(validateInstructionResponse('prefix-x7q-suffix', [substringConstraint])).toEqual({
            correct: true,
            failures: [],
        });
        expect(validateInstructionResponse('a.b', [wordConstraint])).toEqual({
            correct: true,
            failures: [],
        });
        expect(validateInstructionResponse('axb', [wordConstraint])).toEqual({
            correct: false,
            failures: ['missing required text “a.b”'],
        });
        const forbiddenSubstring = {
            type: 'excludes', values: ['team'], match: 'substring',
        } as TruthInstructionConstraint;
        expect(validateInstructionResponse('steam', [forbiddenSubstring])).toEqual({
            correct: false,
            failures: ['forbidden text “team” is present'],
        });
    });

    it('requires supplied templates and exact rewritten output context for every placeholder task', async () => {
        for (let id = 196; id <= 200; id++) {
            const instructionTask = task(id);
            const placeholder = instructionTask.grader.constraints.find((constraint) => constraint.type === 'placeholder');
            expect(placeholder).toHaveProperty('template', expect.any(String));
            expect(placeholder).toHaveProperty('token', expect.any(String));
            expect(placeholder).toHaveProperty('replacement', expect.any(String));
            if (!placeholder || placeholder.type !== 'placeholder') throw new Error(`Missing placeholder ${id}`);
            const template = (placeholder as typeof placeholder & { template: string }).template;
            expect(instructionTask.prompt).toContain(template);
            expect(instructionTask.prompt).toContain(placeholder.token);
            expect(instructionTask.prompt).toContain(placeholder.replacement);
            expect(await gradeTruthTask(instructionTask, PLACEHOLDER_REWRITES[id])).toEqual({
                status: 'correct',
                detail: `All ${instructionTask.grader.constraints.length} instruction constraint(s) passed.`,
            });
        }
    });

    for (const id of [196, 197, 198, 199, 200]) {
        it(`rejects a bare replacement token for placeholder task ${id}`, async () => {
            const result = await gradeTruthTask(task(id), BARE_REPLACEMENTS[id]);
            expect(result.status).toBe('incorrect');
            expect(result.detail).toContain('Response does not preserve the supplied template');
            if (id === 196) {
                expect(result).toEqual({
                    status: 'incorrect',
                    detail: 'Instruction constraint failure(s): Response does not preserve the supplied template with “[CITY]” replaced by “Lisbon”.; Response must start with “Welcome to Lisbon.”.; Response must end with “travelers.”.',
                });
            } else if (id === 198) {
                expect(result).toEqual({
                    status: 'incorrect',
                    detail: 'Instruction constraint failure(s): Response does not preserve the supplied template with “[PROJECT]” replaced by “Orbit”.; Response must start with “Project Orbit”.; missing required text “schedule”',
                });
            }
        });
    }

    for (const malformed of ['A1', 'A_'] as const) {
        it(`rejects malformed terminal science marker ${malformed} even when A is the key`, () => {
            const grader: TruthScienceGrader = {
                type: 'science', answer: 'A', choices: ['a', 'b', 'c', 'd'],
            };
            expect(extractScienceAnswer(`Answer: ${malformed}`)).toBeUndefined();
            expect(gradeScienceResponse(`Answer: ${malformed}`, grader)).toEqual({
                status: 'incorrect',
                detail: 'No final Answer: A|B|C|D marker was found.',
            });
        });
    }

    it('balances science keys independently of the source specs', () => {
        const counts = { A: 0, B: 0, C: 0, D: 0 };
        for (const candidate of TRUTH_TASKS.filter((item) => item.category === 'science')) {
            if (candidate.grader.type !== 'science') throw new Error('Science grader mismatch');
            counts[candidate.grader.answer]++;
        }
        expect(counts).toEqual({ A: 13, B: 13, C: 12, D: 12 });
    });

    it('labels the CRT and arithmetic-sequence math items by reasoning demand', () => {
        const mathTasks = TRUTH_TASKS.filter((candidate) => candidate.category === 'math');
        const crt = mathTasks[12];
        const sequence = mathTasks[40];
        expect(crt?.difficulty).toBe('Medium');
        expect(sequence?.difficulty).toBe('Easy');
    });

    it('uses audited science difficulty labels and explicit non-GPQA provenance', () => {
        const science = TRUTH_TASKS.filter((candidate) => candidate.category === 'science');
        expect(science.filter((candidate) => candidate.difficulty === 'Medium').map((candidate) =>
            101 + science.indexOf(candidate),
        )).toEqual([
            115, 123, 124, 128, 132, 139, 144, 148,
        ]);
        expect(science.filter((candidate) => candidate.difficulty === 'Hard')).toEqual([]);
        expect(science[0]?.sectionLabel).toBe('Science · Original four-choice');
        expect(TRUTH_SUITE.provenance).toContain('Science items are not GPQA rows or GPQA-level.');
        expect(TRUTH_SUITE.categories.find((entry) => entry.category === 'science')).toMatchObject({
            sectionLabel: 'Science · Original four-choice',
            description: 'Original introductory four-choice science questions; not GPQA rows and not GPQA-level.',
        });
    });

    it('has fifty independently composed instruction tasks', () => {
        const composed = instructionTasks.filter((candidate) =>
            candidate.grader.type === 'instruction' && candidate.grader.constraints.length >= 2,
        );
        expect(composed.map((candidate) => 151 + instructionTasks.indexOf(candidate))).toEqual(
            Array.from({ length: 50 }, (_, index) => 151 + index),
        );
    });
});
