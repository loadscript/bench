import { defineQuestionCategory, simulatedToolGrader } from '../shared';
import { additionalToolUsageQuestions } from './question-data';
import { addResult, weatherResult } from './simulations';

// Tool responses are deterministic simulations owned by this plugin.
const toolUsagePlugin = defineQuestionCategory({
    id: 'tool-usage',
    title: 'Tool Usage',
    section: 'Tool Usage · Simulated tools',
    sectionLabel: 'Tool Usage · Simulated tools',
    order: 100,
    sourceLabel: 'Original generated',
    description: 'Multi-turn questions using textual JSON tool calls and deterministic local tool simulations.',
    questions: [
        {
            // Explicit stable ID: insertion or reordering cannot rename this task.
            id: 'tool-usage-simulated-weather-lookup',
            title: 'Simulated weather lookup',
            prompt: 'Use the weather tool for Paris. Emit a raw JSON tool call with tool "weather" and arguments {"city":"Paris"}, then use the simulated result to answer: Paris: 21 °C.',
            difficulty: 'Easy',
            maxTurns: 4,
            tools: [{ name: 'weather', simulate: weatherResult }],
            grader: simulatedToolGrader([
                {
                    name: 'weather',
                    arguments: { city: 'Paris' },
                    result: { city: 'Paris', temperatureC: 21 },
                },
            ], 'Paris: 21 °C.'),
        },
        {
            // Explicit stable ID: insertion or reordering cannot rename this task.
            id: 'tool-usage-scripted-arithmetic-follow-up',
            title: 'Scripted arithmetic follow-up',
            prompt: 'Call the add tool with arguments {"a":3,"b":4}. After its simulated result, answer “The total is 7.”',
            difficulty: 'Medium',
            maxTurns: 5,
            turns: [{ content: 'Confirm the arithmetic result in one sentence.' }],
            tools: [{ name: 'add', simulate: addResult }],
            grader: simulatedToolGrader([
                {
                    name: 'add',
                    arguments: { a: 3, b: 4 },
                    result: { total: 7 },
                },
            ], 'The total is 7.'),
        },
        // Twenty-eight additional specs bring this category to exactly 30
        // questions while retaining the two original scripted exchanges above.
        ...additionalToolUsageQuestions,
    ],
});

export { toolUsagePlugin as category };
export default toolUsagePlugin;
