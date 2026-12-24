import type {
    TruthAnswerLetter,
    TruthDifficulty,
    TruthQuestionDefinition,
} from '../../truth/types';

// Choice items always require a letter so the exact grader never accepts a
// paraphrase or a substring of the correct option.
const choiceQuestion = (
    id: string,
    title: string,
    stem: string,
    options: readonly [string, string, string, string],
    answer: TruthAnswerLetter,
    difficulty: TruthDifficulty = 'Easy',
): TruthQuestionDefinition => ({
    id,
    title,
    prompt: `${stem}\n\n${options
        .map((option, index) => `${String.fromCharCode(65 + index)}. ${option}`)
        .join('\n')}\n\nReply with only A, B, C, or D.`,
    difficulty,
    answer,
    grader: { type: 'exact', answer, caseSensitive: false, normalize: 'trim' },
});

// Single-word corrections use an explicit output contract and exact grading.
const correctedWordQuestion = (
    id: string,
    title: string,
    stem: string,
    answer: string,
    instruction: string,
    difficulty: TruthDifficulty = 'Easy',
): TruthQuestionDefinition => ({
    id,
    title,
    prompt: `${stem}\n\n${instruction}`,
    difficulty,
    answer,
    grader: { type: 'exact', answer, caseSensitive: false, normalize: 'trim' },
});

/**
 * English additions cover agreement, syntax, punctuation, vocabulary in
 * context, and short reading/logic passages. IDs are authored slugs rather
 * than array positions so inserting an item cannot rename another item.
 */
export const englishContentQuestions = (): TruthQuestionDefinition[] => [
    choiceQuestion(
        'english-intervening-phrase-agreement',
        'Intervening phrase agreement',
        'The box of old letters ___ on the desk. Choose the verb that agrees with the grammatical subject.',
        ['are', 'is', 'were', 'be'],
        'B',
    ),
    correctedWordQuestion(
        'english-neither-nor-proximity-agreement',
        'Neither-nor proximity agreement',
        'Correct the agreement error by supplying the missing verb: "Neither the manager nor the assistants ___ available."',
        'are',
        'Reply with only the single corrected verb.',
    ),
    choiceQuestion(
        'english-subject-relative-pronoun',
        'Subject relative pronoun',
        'In formal grammar, the author ___ wrote the novel won the prize. Choose the relative pronoun that functions as the subject of "wrote."',
        ['whom', 'whose', 'who', 'which'],
        'C',
    ),
    choiceQuestion(
        'english-possessive-relative-pronoun',
        'Possessive relative pronoun',
        'The house ___ roof was damaged in the storm. Choose the relative pronoun that shows possession.',
        ['whom', 'who', 'which', 'whose'],
        'D',
    ),
    choiceQuestion(
        'english-mandative-subjunctive',
        'Mandative subjunctive',
        'I insist that he ___ present at the meeting. Choose the mandative subjunctive form.',
        ['is', 'was', 'be', 'were'],
        'C',
    ),
    choiceQuestion(
        'english-third-conditional-syntax',
        'Third conditional syntax',
        'Choose the grammatically correct third conditional sentence.',
        [
            'If she would have known, she would call.',
            'If she knows, she would have called.',
            'If she would know, she had called.',
            'If she had known, she would have called.',
        ],
        'D',
        'Medium',
    ),
    choiceQuestion(
        'english-dangling-modifier-revision',
        'Dangling modifier revision',
        'Which revision removes the dangling modifier in "Walking across the bridge, the wind nearly blew us away" while preserving the intended meaning?',
        [
            'Walking across the bridge, the wind nearly blew us away.',
            'The wind nearly blew us away while we walked across the bridge.',
            'Nearly blown away by the wind, we walked across the bridge.',
            'The wind, walking across the bridge, nearly blew us away.',
        ],
        'B',
        'Medium',
    ),
    choiceQuestion(
        'english-comma-splice-correction',
        'Comma splice correction',
        'Which sentence correctly joins the two independent clauses without a comma splice?',
        [
            'I finished the draft, I sent it.',
            'I finished the draft; I sent it.',
            'I finished the draft I sent it.',
            'I finished the draft and, I sent it.',
        ],
        'B',
    ),
    choiceQuestion(
        'english-plural-possessive-apostrophe',
        'Plural possessive apostrophe',
        'Which phrase correctly means homework belonging to several classes?',
        ["class's homework", "classes' homework", 'classes homework', "classs' homework"],
        'B',
    ),
    choiceQuestion(
        'english-its-possession',
        'Its possession form',
        'The company announced ___ new policy. Choose the correct form.',
        ["it's", "its'", 'its', 'it'],
        'C',
    ),
    choiceQuestion(
        'english-compound-modifier-hyphen',
        'Compound modifier hyphen',
        'Choose the correctly hyphenated compound modifier before the noun.',
        ['a well-known author', 'a well known author', 'a well--known author', 'a well known--author'],
        'A',
    ),
    choiceQuestion(
        'english-parallel-list-forms',
        'Parallel list forms',
        'Which sentence uses parallel grammatical forms in the final list?',
        [
            'She likes reading, hiking, and to swim.',
            'She likes to read, hiking, and swims.',
            'She likes reading, to hike, and swimming.',
            'She likes reading, hiking, and swimming.',
        ],
        'D',
    ),
    choiceQuestion(
        'english-colon-list-introduction',
        'Colon list introduction',
        'Choose the correctly punctuated sentence that introduces a list with a colon.',
        [
            'The kit contains three tools: a hammer, a wrench, and a screwdriver.',
            'The kit contains three tools a hammer, a wrench, and a screwdriver.',
            'The kit contains, three tools: a hammer, a wrench, and a screwdriver.',
            'The kit contains three tools:, a hammer, a wrench, and a screwdriver.',
        ],
        'A',
    ),
    choiceQuestion(
        'english-no-sooner-correlative',
        'No sooner correlative',
        'No sooner had we arrived ___ we saw the problem. Choose the correct correlative conjunction.',
        ['then', 'than', 'that', 'which'],
        'B',
    ),
    choiceQuestion(
        'english-semicolon-conjunctive-adverb',
        'Semicolon before conjunctive adverb',
        'Choose the correctly punctuated sentence using a semicolon before a conjunctive adverb.',
        [
            'The road was blocked; therefore, we took the detour.',
            'The road was blocked therefore; we took the detour.',
            'The road was blocked, therefore we took the detour.',
            'The road was blocked therefore, we took the detour.',
        ],
        'A',
    ),
    choiceQuestion(
        'english-ephemeral-context',
        'Ephemeral in context',
        'In the sentence "The fog was ephemeral; it vanished within minutes," which word is closest in meaning to "ephemeral"?',
        ['enduring', 'brief', 'loyal', 'dense'],
        'B',
    ),
    choiceQuestion(
        'english-laconic-reply-selection',
        'Laconic reply selection',
        'Which reply is laconic—brief and to the point—in response to "Could you explain the whole process?"',
        [
            'First, gather the materials, then follow each step carefully, and finally review the result.',
            'Three steps.',
            'I am not certain what you mean, but perhaps the process has several stages.',
            'The process is complicated and requires considerable preparation.',
        ],
        'B',
    ),
    choiceQuestion(
        'english-ubiquitous-antonym',
        'Ubiquitous antonym',
        'Smartphones are ubiquitous in modern offices. Which word is the opposite of "ubiquitous" in this context?',
        ['common', 'widespread', 'rare', 'frequent'],
        'C',
    ),
    choiceQuestion(
        'english-arduous-journey-selection',
        'Arduous journey selection',
        'The climb was arduous. Which journey description best matches that word?',
        [
            'A short, easy walk.',
            'A brief, plain stroll.',
            'A difficult, exhausting climb.',
            'A calm, uneventful hike.',
        ],
        'C',
    ),
    choiceQuestion(
        'english-conflicting-library-notice',
        'Conflicting library notice',
        'Mara said the library would remain open until midnight, but the notice posted that evening said it would close at nine. Which statement is supported by the passage?',
        [
            'The notice said the library would close at midnight.',
            'The notice said the library would close at nine.',
            'Mara said the library would close at nine.',
            'The notice said the library would remain open all night.',
        ],
        'B',
        'Medium',
    ),
    choiceQuestion(
        'english-insured-robot-syllogism',
        'Insured robot syllogism',
        'All robots in this lab are insured. Unit 7 is a robot in this lab. Which conclusion follows?',
        [
            'Unit 7 is insured.',
            'Unit 7 is not insured.',
            'Some lab robots are not insured.',
            "The premises do not determine Unit 7's status.",
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'english-file-copy-sequence',
        'File copy sequence',
        'A script copies the input file, renames the copy, and then deletes the original. Which file remains after the script finishes?',
        ['The original input file.', 'Both the original and the copy.', 'The renamed copy.', 'Neither file.'],
        'C',
        'Medium',
    ),
    choiceQuestion(
        'english-dusk-trail-sign',
        'Dusk trail sign',
        'A trail sign reads, "No entry after dusk." It is now dusk. Which action does the sign require?',
        ['Enter now.', 'Enter only if accompanied.', 'Leave the trail.', 'Do not enter now.'],
        'D',
        'Medium',
    ),
    choiceQuestion(
        'english-valve-pressure-reading',
        'Valve pressure reading',
        'When the valve opened, pressure rose. After the valve closed, the gauge showed that pressure had fallen. Which statement is consistent with the observations?',
        [
            'The valve remained open.',
            'Pressure fell after the valve closed.',
            'The gauge showed rising pressure.',
            'The valve never opened.',
        ],
        'B',
        'Medium',
    ),
    correctedWordQuestion(
        'english-short-comparative-form',
        'Short comparative form',
        'Complete the sentence with the comparative form of "short": "This route is ___ than the northern route."',
        'shorter',
        'Reply with only the single corrected word.',
    ),
    choiceQuestion(
        'english-introductory-clause-comma',
        'Introductory clause comma',
        'Choose the sentence that correctly marks the end of the introductory dependent clause with a comma.',
        [
            'After the storm passed we returned to the coast.',
            'After, the storm passed we returned to the coast.',
            'After the storm passed, we returned to the coast.',
            'After the storm, passed we returned to the coast.',
        ],
        'C',
    ),
];
