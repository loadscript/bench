import { exactMultilineAnswerGrader } from '../shared';
import type { TruthDifficulty, TruthQuestionDefinition } from '../../truth/types';

interface PythonKnownAnswerSpec {
    id: string;
    title: string;
    source: string;
    answer: string;
    difficulty?: TruthDifficulty;
}

// Python additions are complete, deterministic output-comprehension programs.
// The prompt defines line terminators explicitly; no Python interpreter is
// invoked by the benchmark plugin.
export const pythonAdditionSpecs: readonly PythonKnownAnswerSpec[] = [
    // Slicing and comprehensions.
    {
        id: 'python-slice-step',
        title: 'Python stepped slice',
        difficulty: 'Easy',
        source: `values = [0, 1, 2, 3, 4, 5]
print(values[1:6:2])`,
        answer: '[1, 3, 5]',
    },
    {
        id: 'python-negative-slice',
        title: 'Python negative slice',
        difficulty: 'Easy',
        source: `print([1, 2, 3, 4][-3:-1])`,
        answer: '[2, 3]',
    },
    {
        id: 'python-list-comprehension',
        title: 'Python list comprehension',
        difficulty: 'Medium',
        source: `print([number * number for number in range(5) if number % 2 == 0])`,
        answer: '[0, 4, 16]',
    },
    {
        id: 'python-dict-comprehension',
        title: 'Python dict comprehension',
        difficulty: 'Medium',
        source: `result = {key: value * 2 for key, value in [("a", 2), ("b", 3)]}
print(result["a"], result["b"])`,
        answer: '4 6',
    },
    {
        id: 'python-set-union-sorted',
        title: 'Python sorted set union',
        difficulty: 'Medium',
        source: `print(sorted({1, 2, 2, 3} | {3, 4}))`,
        answer: '[1, 2, 3, 4]',
    },
    // Unpacking and string operations.
    {
        id: 'python-tuple-unpacking',
        title: 'Python extended tuple unpacking',
        difficulty: 'Medium',
        source: `first, second, *rest = (1, 2, 3, 4)
print(first, second, rest)`,
        answer: '1 2 [3, 4]',
    },
    {
        id: 'python-string-join-upper',
        title: 'Python join and upper',
        difficulty: 'Easy',
        source: `print("-".join(["a", "b", "c"]).upper())`,
        answer: 'A-B-C',
    },
    {
        id: 'python-string-replace-limit',
        title: 'Python limited string replacement',
        difficulty: 'Easy',
        source: `print("a-b-a".replace("a", "x", 1))`,
        answer: 'x-b-a',
    },
    // Mutation and copying.
    {
        id: 'python-slice-assignment',
        title: 'Python slice assignment',
        difficulty: 'Medium',
        source: `values = [1, 2, 3]
values[1:] = [8, 9]
print(values)`,
        answer: '[1, 8, 9]',
    },
    {
        id: 'python-shallow-copy',
        title: 'Python shallow list copy',
        difficulty: 'Medium',
        source: `original = [[1], [2]]
copied = original.copy()
copied[0].append(3)
print(original[0])`,
        answer: '[1, 3]',
    },
    // Function scope and default arguments.
    {
        id: 'python-mutable-default',
        title: 'Python mutable default argument',
        difficulty: 'Hard',
        source: `def add(item, target=[]):
    target.append(item)
    return target
first = add(1)
second = add(2)
print(first is second, first)`,
        answer: 'True [1, 2]',
    },
    {
        id: 'python-local-scope',
        title: 'Python local scope',
        difficulty: 'Medium',
        source: `value = 10
def change():
    value = 20
    return value
print(change(), value)`,
        answer: '20 10',
    },
    {
        id: 'python-nonlocal-update',
        title: 'Python nonlocal update',
        difficulty: 'Medium',
        source: `def outer():
    value = 2
    def inner():
        nonlocal value
        value += 3
    inner()
    return value
print(outer())`,
        answer: '5',
    },
    // Sorting, iterators, and control flow.
    {
        id: 'python-lambda-sort',
        title: 'Python lambda sort',
        difficulty: 'Medium',
        source: `rows = [("b", 2), ("a", 1), ("c", 3)]
ordered = sorted(rows, key=lambda row: row[1])
print([name for name, _ in ordered])`,
        answer: "['a', 'b', 'c']",
    },
    {
        id: 'python-enumerate-start',
        title: 'Python enumerate start',
        difficulty: 'Easy',
        source: `for index, value in enumerate(["a", "b"], 1):
    if index == 2:
        print(value.upper())`,
        answer: 'B',
    },
    {
        id: 'python-while-break',
        title: 'Python while break',
        difficulty: 'Easy',
        source: `number = 0
while True:
    number += 1
    if number == 3:
        break
print(number)`,
        answer: '3',
    },
    {
        id: 'python-for-else',
        title: 'Python for else',
        difficulty: 'Medium',
        source: `for number in [2, 4, 6]:
    if number % 2:
        break
else:
    print("even")`,
        answer: 'even',
    },
    // Exceptions and data conversion.
    {
        id: 'python-exception-finally',
        title: 'Python exception finally output',
        difficulty: 'Medium',
        source: `try:
    1 / 0
except ZeroDivisionError:
    print("zero")
else:
    print("ok")
finally:
    print("done")`,
        answer: 'zero\ndone',
    },
    {
        id: 'python-exception-type-name',
        title: 'Python exception type name',
        difficulty: 'Easy',
        source: `try:
    int("x")
except ValueError as error:
    print(type(error).__name__)`,
        answer: 'ValueError',
    },
    {
        id: 'python-truthiness-conversion',
        title: 'Python truthiness conversion',
        difficulty: 'Medium',
        source: `print(bool(""), bool("0"), bool([]), bool([0]))`,
        answer: 'False True False True',
    },
    {
        id: 'python-numeric-string-conversion',
        title: 'Python numeric string conversion',
        difficulty: 'Easy',
        source: `print(int("12"), int(" 7 "), str(4))`,
        answer: '12 7 4',
    },
    // Equality, assignment, and lazy iteration.
    {
        id: 'python-equality-identity',
        title: 'Python equality versus identity',
        difficulty: 'Medium',
        source: `first = [1]
second = [1]
print(first == second, first is second)`,
        answer: 'True False',
    },
    {
        id: 'python-swap-unpacking',
        title: 'Python swap unpacking',
        difficulty: 'Easy',
        source: `first, second = 2, 5
first, second = second, first
print(first, second)`,
        answer: '5 2',
    },
    {
        id: 'python-generator-sum',
        title: 'Python generator sum',
        difficulty: 'Medium',
        source: `def squares():
    for number in range(4):
        yield number * number
print(sum(squares()))`,
        answer: '14',
    },
    {
        id: 'python-iterator-next',
        title: 'Python iterator next',
        difficulty: 'Easy',
        source: `values = iter([4, 5])
print(next(values), next(values))`,
        answer: '4 5',
    },
    // Standard-library protocols.
    {
        id: 'python-context-manager',
        title: 'Python context manager',
        difficulty: 'Hard',
        source: `class Box:
    def __enter__(self):
        return "open"
    def __exit__(self, *args):
        return False
with Box() as value:
    print(value)`,
        answer: 'open',
    },
    {
        id: 'python-dataclass-init',
        title: 'Python dataclass generated init',
        difficulty: 'Medium',
        source: `from dataclasses import dataclass
@dataclass
class Point:
    x: int
    y: int
point = Point(2, 3)
print(point.x, point.y)`,
        answer: '2 3',
    },
];

const pythonOutputPrompt = (source: string): string =>
    `\`\`\`python\n${source}\n\`\`\`\n\nWhat exact output does this program produce? Return only the printed text without the final line terminator, with no code fence or explanation. Separate multiple output lines with actual line breaks or the literal "\\n" escape (backslash followed by n). This is known-answer reasoning; Python is not executed.`;

export const pythonAdditionQuestions = (): TruthQuestionDefinition[] =>
    pythonAdditionSpecs.map((spec) => ({
        id: spec.id,
        title: spec.title,
        prompt: pythonOutputPrompt(spec.source),
        difficulty: spec.difficulty ?? 'Easy',
        answer: spec.answer,
        execution: 'plugin',
        grader: exactMultilineAnswerGrader(spec.answer),
    }));
