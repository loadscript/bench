import { describe, expect, it } from 'vitest';
import { validateInstructionResponse } from './instruction-grader';
import { gradeTruthTask } from './grader';
import { TRUTH_TASKS } from './tasks';
import type { InstructionConstraintWithMetadata } from './instruction-data';

interface VerifierCase {
    name: string;
    constraint: InstructionConstraintWithMetadata;
    passing: string;
    failing: string;
    failures: readonly string[];
}

// Every verifier has an exact positive and negative fixture. The expected
// failure strings also prove that validation reports useful detail.
const verifierCases: readonly VerifierCase[] = [
    {
        name: 'contains', constraint: { type: 'contains', values: ['quartz', 'compass'] },
        passing: 'quartz and COMPASS', failing: 'quartz only', failures: ['missing required text “compass”'],
    },
    {
        name: 'excludes', constraint: { type: 'excludes', values: ['banana'] },
        passing: 'a fruitless journey', failing: 'a banana journey', failures: ['forbidden text “banana” is present'],
    },
    {
        name: 'upper letter case', constraint: { type: 'letterCase', case: 'upper' },
        passing: 'HELLO WORLD', failing: 'Hello world', failures: ['Response must contain only uppercase letters.'],
    },
    {
        name: 'lower letter case', constraint: { type: 'letterCase', case: 'lower' },
        passing: 'hello world', failing: 'Hello world', failures: ['Response must contain only lowercase letters.'],
    },
    {
        name: 'word count', constraint: { type: 'wordCount', min: 4, max: 4 },
        passing: 'one two three four', failing: 'one two', failures: ['word count 2 is outside 4–4'],
    },
    {
        name: 'paragraph count', constraint: { type: 'paragraphCount', count: 2 },
        passing: 'first\n\nsecond', failing: 'first\nsecond', failures: ['paragraph count 1 does not equal 2'],
    },
    {
        name: 'bullet count', constraint: { type: 'bulletCount', count: 2 },
        passing: '- one\n2. two', failing: '- one\ntwo', failures: ['bullet count 1 does not equal 2'],
    },
    {
        name: 'line count', constraint: { type: 'lineCount', count: 2 },
        passing: 'one\n\ntwo', failing: 'one\n\n', failures: ['non-empty line count 1 does not equal 2'],
    },
    {
        name: 'start text', constraint: { type: 'startsWith', text: 'Hello,' },
        passing: 'Hello, world', failing: 'hello, world', failures: ['Response must start with “Hello,”.'],
    },
    {
        name: 'end text', constraint: { type: 'endsWith', text: 'goodbye' },
        passing: 'well goodbye', failing: 'well goodbye!', failures: ['Response must end with “goodbye”.'],
    },
    {
        name: 'JSON shape', constraint: { type: 'jsonShape', fields: [{ key: 'name', kind: 'string' }, { key: 'age', kind: 'number' }] },
        passing: '{"name":"Ada","age":37}', failing: '{"name":"Ada","age":"37","extra":true}',
        failures: ['field “age” must be number; additional field(s): extra'],
    },
    {
        name: 'placeholder replacement',
        constraint: {
            type: 'placeholder', token: '[CITY]', replacement: 'Lisbon',
            template: 'Welcome to [CITY]. [CITY] is ready.',
        },
        passing: 'Welcome to Lisbon. Lisbon is ready.',
        failing: '[CITY] is calm',
        failures: [
            'placeholder “[CITY]” was not replaced',
            'replacement “Lisbon” is missing',
            'Response does not preserve the supplied template with “[CITY]” replaced by “Lisbon”.',
        ],
    },
];

describe('instruction verifier contracts', () => {
    for (const testCase of verifierCases) {
        it(`accepts and rejects ${testCase.name} with exact failures`, () => {
            expect(validateInstructionResponse(testCase.passing, [testCase.constraint])).toEqual({
                correct: true,
                failures: [],
            });
            expect(validateInstructionResponse(testCase.failing, [testCase.constraint])).toEqual({
                correct: false,
                failures: testCase.failures,
            });
        });
    }

    it('rejects an empty response even when the only constraint is absence', () => {
        expect(validateInstructionResponse('   ', [{ type: 'excludes', values: ['banana'] }])).toEqual({
            correct: false,
            failures: ['Response must not be empty.'],
        });
    });

    it('ignores bullet markers when counting words', () => {
        const constraint: InstructionConstraintWithMetadata = { type: 'wordCount', min: 4, max: 4 };
        expect(validateInstructionResponse('- one\n- two\n- three\n- four', [constraint])).toEqual({
            correct: true, failures: [],
        });
        expect(validateInstructionResponse('- one\n- two', [constraint])).toEqual({
            correct: false, failures: ['word count 2 is outside 4–4'],
        });
    });

    it('allows additional JSON fields only when declared', () => {
        const constraint: InstructionConstraintWithMetadata = {
            type: 'jsonShape', fields: [{ key: 'city', kind: 'string' }], allowAdditional: true,
        };
        expect(validateInstructionResponse('{"city":"Lisbon","population":1}', [constraint])).toEqual({
            correct: true, failures: [],
        });
        expect(validateInstructionResponse('not json', [constraint])).toEqual({
            correct: false, failures: ['Response is not a single valid JSON value.'],
        });
    });

    it('checks every constraint in a composed response', () => {
        const constraints: readonly InstructionConstraintWithMetadata[] = [
            { type: 'startsWith', text: 'Alpha' },
            { type: 'endsWith', text: 'omega' },
            { type: 'contains', values: ['alpha', 'beta'] },
            { type: 'excludes', values: ['gamma'] },
            { type: 'wordCount', min: 6, max: 10 },
        ];
        expect(validateInstructionResponse('Alpha beta one two three four five omega', constraints)).toEqual({
            correct: true, failures: [],
        });
        expect(validateInstructionResponse('Alpha gamma', constraints)).toEqual({
            correct: false,
            failures: [
                'Response must end with “omega”.',
                'missing required text “beta”',
                'forbidden text “gamma” is present',
                'word count 2 is outside 6–10',
            ],
        });
    });

    it('rejects a replacement that drops the supplied output context', () => {
        const constraint: InstructionConstraintWithMetadata = {
            type: 'placeholder', token: '[CITY]', replacement: 'Lisbon',
            template: 'Welcome to [CITY].',
        };
        expect(validateInstructionResponse('Lisbon', [constraint])).toEqual({
            correct: false,
            failures: ['Response does not preserve the supplied template with “[CITY]” replaced by “Lisbon”.'],
        });
    });
});

// One known-good response per original instruction task makes the suite-wide
// check meaningful: all 50 prompts are graded, not just synthetic constraints.
const INSTRUCTION_FIXTURES: Readonly<Record<number, string>> = {
    151: 'Radio x7q signal guides night travelers',
    152: 'Lantern spice stalls glow\n\nA compass guides shoppers home',
    153: '{"observatory":"Andes","altitude":2400,"open":true}',
    154: 'HARBOR VELVET LIGHTS GUIDE SAILORS HOME',
    155: 'north pier opens\nferry waits\ndone',
    156: '- oats\n- beans\n- rice',
    157: 'The quiet gallery opens\n\n sculptures face the garden\n\nVisitors leave through the east door',
    158: 'tide rises\nboats depart\nlanterns lit\nharbor closed',
    159: 'Trail: north ridge ahead today',
    160: '{"city":"Lisbon","population":600000,"coastal":true,"note":"harbor"}',
    161: 'LAUNCH: CREW READY FOR DEPARTURE',
    162: 'friend thanks for today\nsee you',
    163: 'THE BRIDGE OPENS\n\nGARDENS BLOOM',
    164: '- basil\n- lemon',
    165: 'TOOL ONE\nTOOL TWO\nTOOL THREE',
    166: 'market stalls open every morning',
    167: 'north star\n\n guides tired explorers home safely',
    168: 'Welcome new friend today my friend',
    169: '- courage\n- persist\n- begin\n- grow',
    170: 'ink one\nink two\nink three\nink four\nink five\nink six',
    171: 'the quiet room waits\n\nbring your favorite book',
    172: 'Garden: prepare beds\n\nAdd soil gently\n\nWater before noon',
    173: 'bridge spans the river\n\nthe crossing opens at dawn',
    174: 'the map unfolded\n\nwe crossed the hill\n\na storm passed\n\nwe walked home',
    175: 'light rain at dawn\n\nclouds gathered\n\nshowers continued',
    176: 'Plan:\n- crew checks fuel\n- crew boards\n- crew departs',
    177: '- charger\n- books\n- socks\n- tokens',
    178: '- rest well\n- good night',
    179: 'Agenda:\n- welcome\n- demo\n- practice\n- questions\n- close',
    180: '- alpha\n- beta\n- gamma',
    181: 'Brief: route one\nroute two\nroute three',
    182: 'map ready\nroute one\nroute two\ncomplete',
    183: 'quiet morning\ncoffee ready',
    184: 'EXPEDITION north\ncamp one\ncamp two\ncamp three\ncamp four',
    185: 'ALARM ONE\nALARM TWO\nALARM THREE',
    186: 'Hello, friend welcome today my friend',
    187: 'safe travels my friend goodbye',
    188: 'Report: audit one two end.',
    189: 'Dear team volunteers welcome',
    190: 'Thanks appreciation Thank you.',
    191: '{"name":"Ada","age":37,"active":true}',
    192: '{"city":"Lisbon","population":545000,"coastal":true,"region":"Iberia"}',
    193: '{"title":"Field notes","tags":["science"],"score":4}',
    194: '{"ok":true,"count":2,"message":"done"}',
    195: '{"query":"science news","limit":5,"filters":{},"extra":true}',
    196: 'Welcome to Lisbon. Lisbon is ready for travelers.',
    197: 'Hello Ada, welcome to the reading club. Ada, please bring a notebook.',
    198: 'Project Orbit schedule: Orbit launches on Monday.',
    199: 'Date: 2027-01-15\nStatus: 2027-01-15 is confirmed.',
    200: 'Alpha delta beta one two three four five omega',
};

describe('all instruction tasks', () => {
    it('returns explanatory incorrect results through the public grader', async () => {
        const instructionTasks = TRUTH_TASKS.filter((task) => task.category === 'instructions');
        const containsTask = instructionTasks[1];
        const jsonTask = instructionTasks[40];
        if (!containsTask || !jsonTask) throw new Error('Missing instruction tasks');
        expect(await gradeTruthTask(containsTask, 'Lantern spice')).toEqual({
            status: 'incorrect',
            detail: 'Instruction constraint failure(s): paragraph count 1 does not equal 2; missing required text “compass”',
        });
        expect(await gradeTruthTask(jsonTask, 'not json')).toEqual({
            status: 'incorrect',
            detail: 'Instruction constraint failure(s): Response is not a single valid JSON value.',
        });
    });

    it('rejects empty output for every instruction task', async () => {
        const tasks = TRUTH_TASKS.filter((task) => task.category === 'instructions');
        expect(tasks).toHaveLength(50);
        for (const task of tasks) {
            expect(await gradeTruthTask(task, '')).toEqual({
                status: 'incorrect',
                detail: 'Instruction constraint failure(s): Response must not be empty.',
            });
        }
    });

    it('has 50 known-good responses and grades every one correctly', async () => {
        expect(Object.keys(INSTRUCTION_FIXTURES)).toHaveLength(50);
        const tasks = TRUTH_TASKS.filter((task) => task.category === 'instructions');
        expect(tasks).toHaveLength(50);
        for (const [index, task] of tasks.entries()) {
            const legacyId = 151 + index;
            const response = INSTRUCTION_FIXTURES[legacyId];
            if (response === undefined) throw new Error(`Missing instruction fixture ${legacyId}`);
            const result = await gradeTruthTask(task, response);
            expect(result).toEqual({
                status: 'correct',
                detail: `All ${task.grader.constraints.length} instruction constraint(s) passed.`,
            });
        }
    });
});
