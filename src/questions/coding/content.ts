import type {
    TruthAnswerLetter,
    TruthDifficulty,
    TruthQuestionDefinition,
} from '../../truth/types';

// Every reasoning item has one constrained answer; no source-substring or
// execution-based grading is used for these language-neutral questions.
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

const tracedIntegerQuestion = (
    id: string,
    title: string,
    pseudocode: string,
    answer: string,
): TruthQuestionDefinition => ({
    id,
    title,
    prompt: `Trace this pseudocode by hand; do not execute it.\n\n\`\`\`text\n${pseudocode}\n\`\`\`\n\nWhat integer is returned? Reply with only the integer.`,
    difficulty: 'Medium',
    answer,
    grader: { type: 'exact', answer, caseSensitive: false, normalize: 'trim' },
});

/**
 * Coding additions are deliberately language-neutral: asymptotic complexity,
 * data-structure invariants, algorithm correctness, and pseudocode tracing.
 * Stable descriptive IDs keep additions independent of insertion order.
 */
export const codingContentQuestions = (): TruthQuestionDefinition[] => [
    choiceQuestion(
        'coding-binary-search-worst-case',
        'Binary search worst-case complexity',
        'A sorted array of n distinct values is searched by repeatedly halving the remaining range. What is the worst-case time complexity?',
        ['O(n)', 'O(n log n)', 'O(log n)', 'O(1)'],
        'C',
    ),
    choiceQuestion(
        'coding-linear-search-worst-case',
        'Linear search worst-case complexity',
        'An unsorted array of n values is scanned from beginning to end until the target is found. What is the worst-case time complexity?',
        ['O(n)', 'O(log n)', 'O(1)', 'O(n²)'],
        'A',
    ),
    choiceQuestion(
        'coding-hash-table-average-lookup',
        'Hash table average lookup',
        'Under uniform hashing and a bounded load factor, what is the expected average-case time to look up a key in a hash table?',
        ['O(n)', 'O(log n)', 'O(1)', 'O(n log n)'],
        'C',
    ),
    choiceQuestion(
        'coding-binary-heap-insert',
        'Binary heap insertion',
        'What is the worst-case time to insert one item into a binary min-heap of n items?',
        ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
        'B',
    ),
    choiceQuestion(
        'coding-binary-heap-peek-minimum',
        'Binary heap minimum peek',
        'What is the time to read the minimum item from a valid binary min-heap without removing it?',
        ['O(log n)', 'O(n)', 'O(1)', 'O(n log n)'],
        'C',
    ),
    choiceQuestion(
        'coding-merge-sort-worst-case',
        'Merge sort worst-case complexity',
        'What is the worst-case time complexity of standard merge sort on n items?',
        ['O(n)', 'O(log n)', 'O(n²)', 'O(n log n)'],
        'D',
    ),
    choiceQuestion(
        'coding-randomized-quicksort-average',
        'Randomized quicksort average complexity',
        'Using a uniformly random pivot, what is the average-case time complexity of quicksort on n distinct items?',
        ['O(n log n)', 'O(n)', 'O(log n)', 'O(1)'],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-counting-sort-range-complexity',
        'Counting sort range complexity',
        'For n values drawn from the integer range 0 through k, what is the standard worst-case time complexity of counting sort, including its counting and output passes?',
        ['O(n log n)', 'O(n+k)', 'O(n log k)', 'O(k)'],
        'B',
        'Medium',
    ),
    choiceQuestion(
        'coding-dynamic-array-amortized-append',
        'Dynamic array amortized append',
        'With geometric capacity growth, what is the amortized cost of appending to a dynamic array?',
        ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-linear-recursion-stack-space',
        'Linear recursion stack space',
        'A recursive traversal makes one recursive call per level and has recursion depth n. Ignoring output storage, what auxiliary stack space does it require in the worst case?',
        ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
        'C',
        'Medium',
    ),
    choiceQuestion(
        'coding-memoization-overlapping-subproblems',
        'Memoization of overlapping subproblems',
        'Why does memoization speed up a recursive algorithm with overlapping subproblems?',
        [
            'It stores earlier results so repeated subproblems are not recomputed.',
            'It sorts every subproblem before recursion.',
            'It removes the need for a base case.',
            'It guarantees constant stack space.',
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-stack-lifo-operation',
        'Stack LIFO operation',
        'Which operation does a stack perform?',
        [
            'It removes the least recently pushed item.',
            'It removes the most recently pushed item.',
            'It removes the oldest enqueued item.',
            'It always removes the middle item.',
        ],
        'B',
    ),
    choiceQuestion(
        'coding-queue-fifo-operation',
        'Queue FIFO operation',
        'Which operation does a FIFO queue perform?',
        [
            'It removes the most recently enqueued item.',
            'It reverses all queued items.',
            'It removes an arbitrary item.',
            'It removes the least recently enqueued item.',
        ],
        'D',
    ),
    choiceQuestion(
        'coding-bst-distinct-key-invariant',
        'BST distinct-key invariant',
        'For a binary search tree containing distinct keys, which invariant must hold at every node?',
        [
            'Left-subtree keys are smaller than the node key, and right-subtree keys are larger.',
            'Left-subtree keys are larger than the node key, and right-subtree keys are smaller.',
            'All keys in the tree are equal.',
            'The left and right subtrees always have equal height.',
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-binary-search-range-invariant',
        'Binary search range invariant',
        'During binary search on a sorted array, which invariant justifies discarding half the range after each comparison?',
        [
            'The target, if present, cannot lie in the discarded half.',
            'The discarded half always contains the target.',
            'The remaining range is unsorted.',
            'The target always equals the midpoint.',
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-topological-sort-dag',
        'Topological sort requires a DAG',
        'A directed graph has a topological ordering only when which condition holds?',
        ['It is connected.', 'It is cyclic.', 'It is acyclic.', 'Every vertex has an incoming edge.'],
        'C',
        'Medium',
    ),
    choiceQuestion(
        'coding-bfs-unweighted-shortest-path',
        'BFS unweighted shortest path',
        'In an unweighted undirected graph, which guarantee does breadth-first search provide from a source vertex?',
        [
            'Shortest paths measured in edges to every reachable vertex.',
            'Longest paths to every reachable vertex.',
            'Minimum-weight paths when negative edges are present.',
            'A topological ordering of the graph.',
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-dijkstra-nonnegative-weights',
        'Dijkstra nonnegative weights',
        'Which edge-weight condition is required for the standard Dijkstra shortest-path algorithm to be valid?',
        ['All weights are nonnegative.', 'All weights are negative.', 'Weights must be distinct.', 'The graph must be acyclic.'],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-disjoint-set-amortized-operations',
        'Disjoint-set amortized operations',
        'Which data structure supports dynamic set merging and membership queries with near-constant amortized time when using union by rank and path compression?',
        ['Disjoint-set union.', 'Binary min-heap.', 'Hash set.', 'Linked list.'],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-hash-chaining-collisions',
        'Hash chaining collisions',
        'In hash-table chaining, how are entries with the same hash index handled?',
        [
            'Each bucket stores a collection of colliding entries.',
            'The table rejects all but the first entry.',
            'Entries are moved into a separate tree.',
            'Keys are made unique by renaming them.',
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-comparison-sort-lower-bound',
        'Comparison sort lower bound',
        'What is the worst-case lower bound for comparison-based sorting of n distinct items?',
        ['O(n)', 'Ω(n log n)', 'O(log n)', 'Ω(1)'],
        'B',
        'Medium',
    ),
    choiceQuestion(
        'coding-loop-sum-invariant',
        'Loop sum invariant',
        'Before each iteration of `total <- total + value` over a list, which loop invariant is correct?',
        [
            'Total equals the sum of the values already processed.',
            'Total equals the sum of all values, including unprocessed values.',
            'Total is always zero.',
            'Total equals the number of remaining values.',
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-two-pointer-pair-sum',
        'Two-pointer pair sum',
        'In a nondecreasing sorted array, the two pointers start at opposite ends with the left pointer before the right pointer. To find a pair summing to a target, if their current sum is too small, which move preserves the possibility of finding a valid pair?',
        ['Increment the left pointer.', 'Decrement the right pointer.', 'Increment both pointers.', 'Reset the left pointer to the right pointer.'],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-dfs-visited-set',
        'DFS visited set',
        'Why does graph depth-first search maintain a visited set?',
        [
            'To prevent revisiting vertices and terminate safely on cycles.',
            'To sort every adjacency list.',
            'To compute edge weights.',
            'To remove all cycles from the graph.',
        ],
        'A',
        'Medium',
    ),
    choiceQuestion(
        'coding-divide-conquer-base-case',
        'Divide-and-conquer base case',
        'What role does the base case play in a recursive divide-and-conquer algorithm?',
        [
            'It returns a direct result without further recursive calls for a small input.',
            'It triggers another full recursive call on the same input.',
            'It doubles stack space at every level.',
            'It removes the need to inspect the input.',
        ],
        'A',
        'Medium',
    ),
    tracedIntegerQuestion(
        'coding-pseudocode-break-trace',
        'Pseudocode break trace',
        `last <- -1
for i in [0, 1, 2, 3, 4]:
    if i == 2:
        break
    last <- i
return last`,
        '1',
    ),
    tracedIntegerQuestion(
        'coding-pseudocode-set-size-trace',
        'Pseudocode set size trace',
        `seen <- empty set
for value in [4, 1, 4, 7, 1]:
    seen.add(value)
return size of seen`,
        '3',
    ),
    tracedIntegerQuestion(
        'coding-pseudocode-recursion-trace',
        'Pseudocode recursion trace',
        `f(n):
    if n <= 1:
        return 1
    return f(n - 1) + f(n - 2)

return f(5)`,
        '8',
    ),
];
