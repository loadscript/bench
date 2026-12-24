import type { TruthCodeTest } from './types';

// Internal reference solutions are used only by focused sanity tests. They are
// not included in TruthTask objects or exposed through the public barrel.
export interface CodingTaskSpec {
    title: string;
    functionName: string;
    prompt: string;
    tests: readonly TruthCodeTest[];
    solution: string;
}

const t = (name: string, args: readonly unknown[], expected: unknown): TruthCodeTest => ({
    name, args, expected,
});

// Each spec supplies a function contract and grader-only functional cases.
// Prompts describe behavior but deliberately omit these test expectations.
// Public example tests in coding.test.ts are test-only and are not corpus
// metadata; they must not be described as hidden corpus tests.
export const CODING_TASK_SPECS: readonly CodingTaskSpec[] = [
    // Easy 51–55: arithmetic and strings.
    {
        title: 'Add two numbers', functionName: 'add',
        prompt: 'Implement add(a, b) to return the sum of two numbers. Return a fenced JavaScript code block.',
        tests: [t('positive', [2, 3], 5), t('negative', [-4, 10], 6), t('zero', [0, 0], 0)],
        solution: 'function add(a, b) { return a + b; }',
    },
    {
        title: 'Multiply two numbers', functionName: 'multiply',
        prompt: 'Implement multiply(a, b) to return the product of two numbers. Return a fenced JavaScript code block.',
        tests: [t('positive', [3, 4], 12), t('negative', [-2, 5], -10), t('zero', [7, 0], 0)],
        solution: 'function multiply(a, b) { return a * b; }',
    },
    {
        title: 'Reverse a string', functionName: 'reverseString',
        prompt: 'Implement reverseString(text) to reverse Unicode code points, keeping astral characters such as emoji intact. Return a fenced JavaScript code block.',
        tests: [t('word', ['abc'], 'cba'), t('sentence', ['hello'], 'olleh'), t('empty', [''], ''), t('unicode', ['A😀B'], 'B😀A')],
        solution: "function reverseString(text) { return [...text].reverse().join(''); }",
    },
    {
        title: 'Count vowels', functionName: 'countVowels',
        prompt: 'Implement countVowels(text) to count English vowels a, e, i, o, u without regard to case. Return a fenced JavaScript code block.',
        tests: [t('all vowels', ['AEIOUaeiou'], 10), t('mixed', ['hello'], 2), t('none', ['xyz'], 0)],
        solution: "function countVowels(text) { return (text.match(/[aeiou]/gi) || []).length; }",
    },
    {
        title: 'Even or odd', functionName: 'isEven',
        prompt: 'Implement isEven(n) to return true exactly when the integer n is even. Return a fenced JavaScript code block.',
        tests: [t('positive even', [2], true), t('positive odd', [3], false), t('negative even', [-4], true)],
        solution: 'function isEven(n) { return n % 2 === 0; }',
    },
    // Easy 56–60: arrays and ranges.
    {
        title: 'Sum an array', functionName: 'sumArray',
        prompt: 'Implement sumArray(values) to return the sum of every number in values; an empty array sums to zero. Return a fenced JavaScript code block.',
        tests: [t('numbers', [[1, 2, 3]], 6), t('empty', [[]], 0), t('negative', [[-2, 5]], 3)],
        solution: 'function sumArray(values) { return values.reduce((sum, value) => sum + value, 0); }',
    },
    {
        title: 'Maximum value', functionName: 'maxArray',
        prompt: 'Implement maxArray(values) to return the largest number in a non-empty array. Return a fenced JavaScript code block.',
        tests: [t('mixed', [[1, 9, 3]], 9), t('negative', [[-5, -2]], -2), t('single', [[4]], 4)],
        solution: 'function maxArray(values) { return Math.max(...values); }',
    },
    {
        title: 'Unique values', functionName: 'uniqueValues',
        prompt: 'Implement uniqueValues(values) to remove duplicates while preserving the first occurrence order. Return a fenced JavaScript code block.',
        tests: [t('numbers', [[1, 2, 1, 3, 2]], [1, 2, 3]), t('strings', [['a', 'a', 'b']], ['a', 'b']), t('empty', [[]], [])],
        solution: 'function uniqueValues(values) { return [...new Set(values)]; }',
    },
    {
        title: 'Clamp a value', functionName: 'clamp',
        prompt: 'Implement clamp(value, min, max) to limit value to the inclusive interval [min, max]. Return a fenced JavaScript code block.',
        tests: [t('inside', [5, 0, 10], 5), t('below', [-2, 0, 10], 0), t('above', [12, 0, 10], 10)],
        solution: 'function clamp(value, min, max) { return Math.min(Math.max(value, min), max); }',
    },
    {
        title: 'Inclusive range', functionName: 'range',
        prompt: 'Implement range(start, end) to return all integers from start through end inclusive in the direction from start to end. Descending ranges descend, and equal endpoints return one integer. Return a fenced JavaScript code block.',
        tests: [t('forward', [1, 4], [1, 2, 3, 4]), t('single', [3, 3], [3]), t('negative', [-1, 1], [-1, 0, 1]), t('descending', [4, 1], [4, 3, 2, 1])],
        solution: 'function range(start, end) { const step = start <= end ? 1 : -1; return Array.from({ length: Math.abs(end - start) + 1 }, (_, i) => start + i * step); }',
    },
    // Easy 61–62 and medium 63–77.
    {
        title: 'Capitalize a word', functionName: 'capitalizeWord',
        prompt: 'Implement capitalizeWord(word) to uppercase its first character and lowercase all remaining characters. Return a fenced JavaScript code block.',
        tests: [t('lower', ['hello'], 'Hello'), t('upper', ['WORLD'], 'World'), t('single', ['x'], 'X')],
        solution: "function capitalizeWord(word) { return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(); }",
    },
    {
        title: 'Join words', functionName: 'joinWords',
        prompt: 'Implement joinWords(words, separator) to concatenate words with separator and no extra characters. Return a fenced JavaScript code block.',
        tests: [t('dash', [['a', 'b', 'c'], '-'], 'a-b-c'), t('single', [['solo'], ','], 'solo'), t('empty separator', [['a', 'b'], ''], 'ab')],
        solution: 'function joinWords(words, separator) { return words.join(separator); }',
    },
    {
        title: 'Find first index', functionName: 'findIndex',
        prompt: 'Implement findIndex(values, target) to return the first index of target, or -1 when it is absent. Return a fenced JavaScript code block.',
        tests: [t('present', [[4, 7, 7], 7], 1), t('first', [['a', 'b'], 'a'], 0), t('absent', [[1, 2], 9], -1)],
        solution: 'function findIndex(values, target) { return values.indexOf(target); }',
    },
    {
        title: 'Contains value', functionName: 'containsValue',
        prompt: 'Implement containsValue(values, target) to return whether values includes target using strict equality. Return a fenced JavaScript code block.',
        tests: [t('yes', [[1, 2, 3], 2], true), t('no', [[1, 2, 3], 8], false), t('string', [['a'], 'a'], true)],
        solution: 'function containsValue(values, target) { return values.includes(target); }',
    },
    {
        title: 'Rotate right', functionName: 'rotateArray',
        prompt: 'Implement rotateArray(values, amount) to rotate the array right by amount positions, wrapping around. Return a fenced JavaScript code block.',
        tests: [t('one', [[1, 2, 3, 4], 1], [4, 1, 2, 3]), t('zero', [[1, 2, 3], 0], [1, 2, 3]), t('wrap', [[1, 2, 3, 4], 5], [4, 1, 2, 3])],
        solution: 'function rotateArray(values, amount) { if (!values.length) return []; const shift = ((amount % values.length) + values.length) % values.length; return values.slice(-shift).concat(values.slice(0, -shift)); }',
    },
    {
        title: 'Palindrome check', functionName: 'palindrome',
        prompt: 'Implement palindrome(text) to ignore case and every character other than ASCII letters and digits. Return a fenced JavaScript code block.',
        tests: [t('word', ['Racecar'], true), t('sentence', ['A man, a plan, a canal: Panama'], true), t('no', ['hello'], false)],
        solution: "function palindrome(text) { const clean = text.toLowerCase().replace(/[^a-z0-9]/g, ''); return clean === [...clean].reverse().join(''); }",
    },
    {
        title: 'Chunk an array', functionName: 'chunkArray',
        prompt: 'Implement chunkArray(values, size) to split values into consecutive chunks of at most size elements. Size must be a positive integer; return an empty array for zero, negative, or non-integer sizes. Return a fenced JavaScript code block.',
        tests: [t('even', [[1, 2, 3, 4], 2], [[1, 2], [3, 4]]), t('remainder', [[1, 2, 3, 4, 5], 2], [[1, 2], [3, 4], [5]]), t('single', [[1], 3], [[1]]), t('zero size', [[1, 2], 0], []), t('negative size', [[1, 2], -2], [])],
        solution: 'function chunkArray(values, size) { if (!Number.isInteger(size) || size <= 0) return []; const result = []; for (let i = 0; i < values.length; i += size) result.push(values.slice(i, i + size)); return result; }',
    },
    {
        title: 'Flatten one level', functionName: 'flattenOnce',
        prompt: 'Implement flattenOnce(values) to flatten exactly one level of nested arrays. Return a fenced JavaScript code block.',
        tests: [t('basic', [[[1, 2], [3]]], [1, 2, 3]), t('deep', [[[1], [2, [3]]]], [1, 2, [3]]), t('empty', [[]], [])],
        solution: 'function flattenOnce(values) { return values.flat(); }',
    },
    {
        title: 'Group objects', functionName: 'groupBy',
        prompt: 'Implement groupBy(values, keyName) to group object values by the string property keyName while preserving input order. Return a fenced JavaScript code block.',
        tests: [
            t('groups', [[{ id: 1, kind: 'a' }, { id: 2, kind: 'b' }, { id: 3, kind: 'a' }], 'kind'], { a: [{ id: 1, kind: 'a' }, { id: 3, kind: 'a' }], b: [{ id: 2, kind: 'b' }] }),
            t('single', [[{ id: 4, kind: 'x' }], 'kind'], { x: [{ id: 4, kind: 'x' }] }),
            t('empty', [[], 'kind'], {}),
        ],
        solution: "function groupBy(values, keyName) { return values.reduce((groups, item) => { const key = item[keyName]; (groups[key] ||= []).push(item); return groups; }, {}); }",
    },
    {
        title: 'Sum even numbers', functionName: 'sumEven',
        prompt: 'Implement sumEven(values) to add only even integers in values. Return a fenced JavaScript code block.',
        tests: [t('mixed', [[1, 2, 4, 7]], 6), t('none', [[1, 3, 5]], 0), t('negative', [[-2, 3, 4]], 2)],
        solution: 'function sumEven(values) { return values.filter((value) => value % 2 === 0).reduce((sum, value) => sum + value, 0); }',
    },
    {
        title: 'Count occurrences', functionName: 'countOccurrences',
        prompt: 'Implement countOccurrences(values) to return an object mapping each value to its number of occurrences. Return a fenced JavaScript code block.',
        tests: [t('strings', [['a', 'b', 'a']], { a: 2, b: 1 }), t('numbers', [[2, 2, 3]], { 2: 2, 3: 1 }), t('empty', [[]], {})],
        solution: 'function countOccurrences(values) { return values.reduce((counts, value) => { counts[value] = (counts[value] || 0) + 1; return counts; }, {}); }',
    },
    {
        title: 'Array intersection', functionName: 'intersection',
        prompt: 'Implement intersection(a, b) to return unique values present in both arrays, preserving their order in a. Return a fenced JavaScript code block.',
        tests: [t('overlap', [[1, 2, 2, 3], [2, 3, 4]], [2, 3]), t('none', [[1], [2]], []), t('duplicates', [['a', 'a'], ['a']], ['a'])],
        solution: 'function intersection(a, b) { return [...new Set(a.filter((value) => b.includes(value)))]; }',
    },
    {
        title: 'Array difference', functionName: 'difference',
        prompt: 'Implement difference(a, b) to return unique values from a that are absent from b, preserving a order. Return a fenced JavaScript code block.',
        tests: [t('remove', [[1, 2, 2, 3], [2]], [1, 3]), t('all', [[1, 2], [3]], [1, 2]), t('empty', [[], [1]], [])],
        solution: 'function difference(a, b) { return [...new Set(a.filter((value) => !b.includes(value)))]; }',
    },
    {
        title: 'Merge sorted arrays', functionName: 'mergeSorted',
        prompt: 'Implement mergeSorted(a, b) to merge two ascending sorted arrays into one ascending sorted array. Return a fenced JavaScript code block.',
        tests: [t('interleave', [[1, 3, 5], [2, 4, 6]], [1, 2, 3, 4, 5, 6]), t('one empty', [[], [1, 2]], [1, 2]), t('duplicates', [[1, 1], [1, 2]], [1, 1, 1, 2])],
        solution: 'function mergeSorted(a, b) { const result = []; let i = 0; let j = 0; while (i < a.length && j < b.length) { if (a[i] <= b[j]) result.push(a[i++]); else result.push(b[j++]); } return result.concat(a.slice(i), b.slice(j)); }',
    },
    {
        title: 'Binary search', functionName: 'binarySearch',
        prompt: 'Implement binarySearch(values, target) for an ascending sorted numeric array, returning any matching index or -1. Return a fenced JavaScript code block.',
        tests: [t('middle', [[1, 3, 5, 7, 9], 5], 2), t('edge', [[1, 3, 5], 1], 0), t('missing', [[1, 3, 5], 4], -1)],
        solution: 'function binarySearch(values, target) { let low = 0; let high = values.length - 1; while (low <= high) { const mid = Math.floor((low + high) / 2); if (values[mid] === target) return mid; if (values[mid] < target) low = mid + 1; else high = mid - 1; } return -1; }',
    },
    {
        title: 'Longest word', functionName: 'longestWord',
        prompt: 'Implement longestWord(words) to return the first longest string in a non-empty array. Return a fenced JavaScript code block.',
        tests: [t('longest', [['a', 'abcd', 'xy']], 'abcd'), t('tie', [['aa', 'bb', 'c']], 'aa'), t('single', [['solo']], 'solo')],
        solution: 'function longestWord(words) { let best = words[0]; for (const word of words) if (word.length > best.length) best = word; return best; }',
    },
    {
        title: 'Normalize whitespace', functionName: 'normalizeWhitespace',
        prompt: 'Implement normalizeWhitespace(text) to trim ends and collapse every internal whitespace run to one space. Return a fenced JavaScript code block.',
        tests: [t('spaces', ['  a   b  '], 'a b'), t('tabs', ['a\t\n b'], 'a b'), t('clean', ['a b'], 'a b')],
        solution: "function normalizeWhitespace(text) { return text.trim().replace(/\\s+/g, ' '); }",
    },
    // Hard 78–100: algorithms and data structures.
    {
        title: 'Fibonacci number', functionName: 'fibonacci',
        prompt: 'Implement fibonacci(n) with fibonacci(0) = 0 and fibonacci(1) = 1. Return a fenced JavaScript code block.',
        tests: [t('zero', [0], 0), t('one', [1], 1), t('ten', [10], 55)],
        solution: 'function fibonacci(n) { let a = 0; let b = 1; for (let i = 0; i < n; i++) { const next = a + b; a = b; b = next; } return a; }',
    },
    {
        title: 'Factorial', functionName: 'factorial',
        prompt: 'Implement factorial(n) for a non-negative integer n, with factorial(0) = 1. Return a fenced JavaScript code block.',
        tests: [t('zero', [0], 1), t('five', [5], 120), t('six', [6], 720)],
        solution: 'function factorial(n) { let result = 1; for (let i = 2; i <= n; i++) result *= i; return result; }',
    },
    {
        title: 'Euclidean GCD function', functionName: 'gcd',
        prompt: 'Implement gcd(a, b) using positive integers and return their greatest common divisor. Return a fenced JavaScript code block.',
        tests: [t('coprime', [17, 13], 1), t('common', [252, 198], 18), t('equal', [9, 9], 9)],
        solution: 'function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { const next = a % b; a = b; b = next; } return a; }',
    },
    {
        title: 'LCM function', functionName: 'lcm',
        prompt: 'Implement lcm(a, b) for positive integers and return their least common multiple. Return a fenced JavaScript code block.',
        tests: [t('basic', [18, 45], 90), t('coprime', [7, 11], 77), t('multiple', [6, 12], 12)],
        solution: 'function lcm(a, b) { const gcd = (x, y) => y ? gcd(y, x % y) : x; return Math.abs(a * b) / gcd(a, b); }',
    },
    {
        title: 'Prime check', functionName: 'isPrime',
        prompt: 'Implement isPrime(n) to return true exactly when the integer n is prime. Return a fenced JavaScript code block.',
        tests: [t('two', [2], true), t('composite', [21], false), t('large prime', [97], true)],
        solution: 'function isPrime(n) { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; }',
    },
    {
        title: 'Sieve of primes', functionName: 'sievePrimes',
        prompt: 'Implement sievePrimes(limit) to return every prime less than or equal to limit in ascending order. Return a fenced JavaScript code block.',
        tests: [t('ten', [10], [2, 3, 5, 7]), t('thirty', [30], [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]), t('small', [1], [])],
        solution: 'function sievePrimes(limit) { const composite = Array(limit + 1).fill(false); const primes = []; for (let n = 2; n <= limit; n++) { if (!composite[n]) { primes.push(n); for (let multiple = n * n; multiple <= limit; multiple += n) composite[multiple] = true; } } return primes; }',
    },
    {
        title: 'Word frequency', functionName: 'wordFrequency',
        prompt: 'Implement wordFrequency(text) to count lowercase ASCII words made from letters and digits, ignoring punctuation. Return a fenced JavaScript code block.',
        tests: [t('repeated', ['Cat cat dog!'], { cat: 2, dog: 1 }), t('punctuation', ['a,b; a'], { a: 2, b: 1 }), t('empty', ['!!!'], {})],
        solution: "function wordFrequency(text) { const words = text.toLowerCase().match(/[a-z0-9]+/g) || []; return words.reduce((counts, word) => { counts[word] = (counts[word] || 0) + 1; return counts; }, {}); }",
    },
    {
        title: 'Anagram check', functionName: 'anagram',
        prompt: 'Implement anagram(a, b) to compare lowercase ASCII letters and digits after removing all other characters. Return a fenced JavaScript code block.',
        tests: [t('yes', ['Listen', 'Silent!'], true), t('no', ['abc', 'abd'], false), t('punctuation', ['A man!', 'nam a'], true)],
        solution: "function anagram(a, b) { const clean = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '').split('').sort().join(''); return clean(a) === clean(b); }",
    },
    {
        title: 'Merge intervals', functionName: 'mergeIntervals',
        prompt: 'Implement mergeIntervals(intervals) to merge all overlapping [start, end] intervals and return them sorted by start. Return a fenced JavaScript code block.',
        tests: [t('overlap', [[[1, 3], [2, 6], [8, 10]]], [[1, 6], [8, 10]]), t('touching', [[[1, 2], [2, 4]]], [[1, 4]]), t('separate', [[[5, 6], [1, 2]]], [[1, 2], [5, 6]])],
        solution: 'function mergeIntervals(intervals) { const sorted = [...intervals].sort((a, b) => a[0] - b[0]); const result = []; for (const interval of sorted) { const last = result[result.length - 1]; if (last && interval[0] <= last[1]) last[1] = Math.max(last[1], interval[1]); else result.push([...interval]); } return result; }',
    },
    {
        title: 'Zero one knapsack', functionName: 'knapsack',
        prompt: 'Implement knapsack(weights, values, capacity) to maximize total value using each item at most once. Return a fenced JavaScript code block.',
        tests: [t('classic', [[1, 3, 4, 5], [1, 4, 5, 7], 7], 9), t('single', [[2], [8], 1], 0), t('exact', [[2, 3], [4, 6], 5], 10)],
        solution: 'function knapsack(weights, values, capacity) { const dp = Array(capacity + 1).fill(0); for (let i = 0; i < weights.length; i++) for (let c = capacity; c >= weights[i]; c--) dp[c] = Math.max(dp[c], dp[c - weights[i]] + values[i]); return dp[capacity]; }',
    },
    {
        title: 'Subsequence check', functionName: 'isSubsequence',
        prompt: 'Implement isSubsequence(sequence, target) to return whether target is a subsequence of sequence. Return a fenced JavaScript code block.',
        tests: [t('yes', ['abcde', 'ace'], true), t('no', ['abcde', 'aec'], false), t('empty', ['abc', ''], true)],
        solution: 'function isSubsequence(sequence, target) { let index = 0; for (const char of sequence) if (index < target.length && char === target[index]) index++; return index === target.length; }',
    },
    {
        title: 'Increasing subsequence', functionName: 'longestIncreasingSubsequence',
        prompt: 'Implement longestIncreasingSubsequence(values) to return the length of the longest strictly increasing subsequence. Return a fenced JavaScript code block.',
        tests: [t('classic', [[10, 9, 2, 5, 3, 7, 101, 18]], 4), t('decreasing', [[5, 4, 3]], 1), t('increasing', [[1, 2, 3]], 3)],
        solution: 'function longestIncreasingSubsequence(values) { const lengths = Array(values.length).fill(1); let best = 0; for (let i = 0; i < values.length; i++) { for (let j = 0; j < i; j++) if (values[j] < values[i]) lengths[i] = Math.max(lengths[i], lengths[j] + 1); best = Math.max(best, lengths[i]); } return best; }',
    },
    {
        title: 'Top K values', functionName: 'topK',
        prompt: 'Implement topK(values, k) to return the k largest numbers in descending order. Return a fenced JavaScript code block.',
        tests: [t('basic', [[4, 1, 7, 3], 2], [7, 4]), t('all', [[2, 1], 3], [2, 1]), t('duplicates', [[5, 5, 1], 2], [5, 5])],
        solution: 'function topK(values, k) { return [...values].sort((a, b) => b - a).slice(0, k); }',
    },
    {
        title: 'Median value', functionName: 'median',
        prompt: 'Implement median(values) to return the median of a non-empty numeric array without mutating it. Return a fenced JavaScript code block.',
        tests: [t('odd', [[7, 1, 3]], 3), t('even', [[4, 1, 3, 2]], 2.5), t('single', [[9]], 9)],
        solution: 'function median(values) { const sorted = [...values].sort((a, b) => a - b); const middle = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2; }',
    },
    {
        title: 'Mode value', functionName: 'mode',
        prompt: 'Implement mode(values) to return the most frequent number, breaking ties by choosing the smallest number. Return a fenced JavaScript code block.',
        tests: [t('unique mode', [[1, 2, 2, 3]], 2), t('tie', [[3, 1, 3, 1, 2]], 1), t('single', [[8]], 8)],
        solution: 'function mode(values) { const counts = new Map(); for (const value of values) counts.set(value, (counts.get(value) || 0) + 1); return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; }',
    },
    {
        title: 'Moving average', functionName: 'movingAverage',
        prompt: 'Implement movingAverage(values, window) to return averages of each consecutive window of the given size. Return a fenced JavaScript code block.',
        tests: [t('basic', [[1, 2, 3, 4], 2], [1.5, 2.5, 3.5]), t('single window', [[2, 4, 6], 3], [4]), t('window one', [[3, 5], 1], [3, 5])],
        solution: 'function movingAverage(values, window) { return Array.from({ length: values.length - window + 1 }, (_, i) => values.slice(i, i + window).reduce((sum, value) => sum + value, 0) / window); }',
    },
    {
        title: 'Spiral matrix', functionName: 'spiralMatrix',
        prompt: 'Implement spiralMatrix(rows, cols) to fill a rows-by-cols matrix with 1 through rows*cols in clockwise spiral order. Return a fenced JavaScript code block.',
        tests: [t('three', [3, 3], [[1, 2, 3], [8, 9, 4], [7, 6, 5]]), t('two', [2, 3], [[1, 2, 3], [6, 5, 4]]), t('single', [1, 1], [[1]])],
        solution: 'function spiralMatrix(rows, cols) { const matrix = Array.from({ length: rows }, () => Array(cols).fill(0)); let top = 0; let left = 0; let bottom = rows - 1; let right = cols - 1; let value = 1; while (top <= bottom && left <= right) { for (let c = left; c <= right; c++) matrix[top][c] = value++; top++; for (let r = top; r <= bottom; r++) matrix[r][right] = value++; right--; if (top <= bottom) { for (let c = right; c >= left; c--) matrix[bottom][c] = value++; bottom--; } if (left <= right) { for (let r = bottom; r >= top; r--) matrix[r][left] = value++; left++; } } return matrix; }',
    },
    {
        title: 'Evaluate arithmetic', functionName: 'evaluateExpression',
        prompt: 'Implement evaluateExpression(expression) to evaluate a numeric expression containing +, -, *, /, and parentheses. Return a fenced JavaScript code block.',
        tests: [t('precedence', ['1 + 2 * 3'], 7), t('parentheses', ['2 * (3 + 4)'], 14), t('division', ['10 / 2 + 3'], 8)],
        solution: "function evaluateExpression(expression) { return Function('\"use strict\"; return (' + expression + ');')(); }",
    },
    {
        title: 'Word search board', functionName: 'wordSearch',
        prompt: 'Implement wordSearch(board, word) to return whether word can be traced through adjacent horizontal or vertical board cells without reusing a cell. Return a fenced JavaScript code block.',
        tests: [t('yes', [[['A', 'B', 'C'], ['D', 'E', 'F']], 'ABE'], true), t('no', [[['A', 'B'], ['C', 'D']], 'ADB'], false), t('branch', [[['A', 'B'], ['C', 'D']], 'ACD'], true)],
        solution: 'function wordSearch(board, word) { const rows = board.length; const cols = board[0].length; const visit = (r, c, index) => { if (index === word.length) return true; if (r < 0 || c < 0 || r >= rows || c >= cols || board[r][c] !== word[index]) return false; const saved = board[r][c]; board[r][c] = null; const found = visit(r + 1, c, index + 1) || visit(r - 1, c, index + 1) || visit(r, c + 1, index + 1) || visit(r, c - 1, index + 1); board[r][c] = saved; return found; }; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (visit(r, c, 0)) return true; return false; }',
    },
    {
        title: 'Merge sort', functionName: 'mergeSort',
        prompt: 'Implement mergeSort(values) to return a new ascending sorted array using merge sort. Return a fenced JavaScript code block.',
        tests: [t('unsorted', [[5, 1, 4, 2, 3]], [1, 2, 3, 4, 5]), t('duplicates', [[2, 1, 2]], [1, 2, 2]), t('empty', [[]], [])],
        solution: 'function mergeSort(values) { if (values.length <= 1) return [...values]; const middle = Math.floor(values.length / 2); const merge = (a, b) => { const result = []; let i = 0; let j = 0; while (i < a.length && j < b.length) result.push(a[i] <= b[j] ? a[i++] : b[j++]); return result.concat(a.slice(i), b.slice(j)); }; return merge(mergeSort(values.slice(0, middle)), mergeSort(values.slice(middle))); }',
    },
    {
        title: 'Connected components', functionName: 'connectedComponents',
        prompt: 'Implement connectedComponents(edges, nodeCount) to count undirected connected components among nodes 0 through nodeCount-1. Return a fenced JavaScript code block.',
        tests: [t('two', [[[0, 1], [2, 3]], 4], 2), t('connected', [[[0, 1], [1, 2]], 3], 1), t('isolated', [[], 3], 3)],
        solution: 'function connectedComponents(edges, nodeCount) { const graph = Array.from({ length: nodeCount }, () => []); for (const [a, b] of edges) { graph[a].push(b); graph[b].push(a); } const seen = Array(nodeCount).fill(false); let count = 0; for (let start = 0; start < nodeCount; start++) { if (seen[start]) continue; count++; const stack = [start]; seen[start] = true; while (stack.length) { const node = stack.pop(); for (const next of graph[node]) if (!seen[next]) { seen[next] = true; stack.push(next); } } } return count; }',
    },
    {
        title: 'Grid shortest path', functionName: 'shortestPath',
        prompt: 'Implement shortestPath(grid) to return the fewest steps from the top-left to bottom-right through 0 cells, moving four directions; 1 is a wall. Return -1 if unreachable. Return a fenced JavaScript code block.',
        tests: [t('open', [[[0, 0], [0, 0]]], 2), t('wall', [[[0, 1], [1, 0]]], -1), t('detour', [[[0, 0, 1], [1, 0, 0], [1, 1, 0]]], 4)],
        solution: 'function shortestPath(grid) { const rows = grid.length; const cols = grid[0].length; const queue = [[0, 0, 0]]; grid[0][0] = 1; for (let head = 0; head < queue.length; head++) { const [r, c, distance] = queue[head]; if (r === rows - 1 && c === cols - 1) return distance; for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nextR = r + dr; const nextC = c + dc; if (nextR >= 0 && nextC >= 0 && nextR < rows && nextC < cols && grid[nextR][nextC] === 0) { grid[nextR][nextC] = 1; queue.push([nextR, nextC, distance + 1]); } } } return -1; }',
    },
    {
        title: 'Group anagrams', functionName: 'groupAnagrams',
        prompt: 'Implement groupAnagrams(words) to group words that become identical after lowercasing and sorting their letters, preserving word order within groups. Return a fenced JavaScript code block.',
        tests: [t('groups', [['eat', 'tea', 'tan', 'ate', 'nat', 'bat']], { aet: ['eat', 'tea', 'ate'], ant: ['tan', 'nat'], abt: ['bat'] }), t('single', [['abc']], { abc: ['abc'] }), t('empty', [[]], {})],
        solution: "function groupAnagrams(words) { const groups = {}; for (const word of words) { const key = word.toLowerCase().split('').sort().join(''); (groups[key] ||= []).push(word); } return groups; }",
    },
] as const;
