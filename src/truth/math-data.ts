import type { TruthDifficulty } from './types';

// Original integer-answer problems. Answers are stored only in grader metadata;
// prompts contain no boxed answers or solution hints that give them away.
export interface MathTaskSpec {
    title: string;
    prompt: string;
    answer: number;
    // Difficulty is assigned from the reasoning required by each item, not
    // from its ordinal position in the generated corpus.
    difficulty: TruthDifficulty;
}

// Each row is an independently authored integer problem. The five blocks cover
// arithmetic, number theory, combinatorics, geometry, and sequences/algebra.
export const MATH_TASK_SPECS: readonly MathTaskSpec[] = [
    { title: 'Arithmetic blend', prompt: 'Compute 37 × 18 + 42. Give only the integer in a final \\boxed{...}.', answer: 708, difficulty: 'Easy' },
    { title: 'Signed year arithmetic', prompt: 'Evaluate 2024 − 1987 + 315 and place the resulting integer in \\boxed{...}.', answer: 352, difficulty: 'Easy' },
    { title: 'Fraction before subtraction', prompt: 'Find (125 + 75) ÷ 4 − 13. Return the exact integer in \\boxed{...}.', answer: 37, difficulty: 'Easy' },
    { title: 'Products and quotient', prompt: 'Calculate 16 × 9 − 144 ÷ 6. The answer is an integer; box it.', answer: 120, difficulty: 'Easy' },
    { title: 'Difference of close squares', prompt: 'Evaluate 99 × 101 − 9999 and write the integer result as \\boxed{...}.', answer: 0, difficulty: 'Easy' },
    { title: 'Four-number sum', prompt: 'Add 73, 89, 121, and 46. Give the total in the last \\boxed{...}.', answer: 329, difficulty: 'Easy' },
    { title: 'Repeated halving', prompt: 'Compute 256 ÷ 2 ÷ 4, evaluating left to right, and box the integer.', answer: 32, difficulty: 'Easy' },
    { title: 'Cube quotient', prompt: 'Find 8^3 ÷ 16 and return the exact integer in \\boxed{...}.', answer: 32, difficulty: 'Easy' },
    { title: 'Percentage plus constant', prompt: 'Take 45% of 240 and add 17. Box the resulting integer.', answer: 125, difficulty: 'Easy' },
    { title: 'Square difference quotient', prompt: 'Compute (17^2 − 13^2) ÷ 8. The quotient is an integer; box it.', answer: 15, difficulty: 'Easy' },
    { title: 'Greatest common divisor', prompt: 'Find gcd(252, 198). Give the greatest common divisor in \\boxed{...}.', answer: 18, difficulty: 'Medium' },
    { title: 'Least common multiple', prompt: 'Determine lcm(18, 45) and box the exact integer.', answer: 90, difficulty: 'Medium' },
    // The two simultaneous congruences require a CRT-style search or
    // substitution; this is not an Easy ordinal-position arithmetic item.
    { title: 'Simultaneous remainders', prompt: 'Find the smallest positive integer n such that n leaves remainder 3 when divided by 7 and remainder 4 when divided by 11. Box n.', answer: 59, difficulty: 'Medium' },
    { title: 'Counting divisors', prompt: 'How many positive divisors does 360 have? Return the count in \\boxed{...}.', answer: 24, difficulty: 'Medium' },
    { title: 'Digit sum', prompt: 'What is the sum of the decimal digits of 987654321? Box the integer.', answer: 45, difficulty: 'Easy' },
    { title: 'Prime below fifty', prompt: 'Find the largest prime number less than or equal to 50 and box it.', answer: 47, difficulty: 'Easy' },
    { title: 'Powers sum', prompt: 'Evaluate 2^10 + 3^5 and put the integer result in \\boxed{...}.', answer: 1267, difficulty: 'Easy' },
    { title: 'Division remainder', prompt: 'What remainder does 2025 leave when divided by 37? Box the remainder.', answer: 27, difficulty: 'Easy' },
    { title: 'Divisible by six or nine', prompt: 'Count the integers from 1 through 100 that are divisible by 6 or 9 (including both). Box the count.', answer: 22, difficulty: 'Medium' },
    { title: 'Twelve divisors', prompt: 'Find the smallest positive integer having exactly 12 positive divisors. Box that integer.', answer: 60, difficulty: 'Hard' },
    { title: 'Three-digit codes', prompt: 'How many three-digit codes can be made from digits 1 through 9 without repeating a digit? Box the count.', answer: 504, difficulty: 'Medium' },
    { title: 'Four-person selection', prompt: 'In how many ways can 4 people be chosen from a group of 10? Box the number of selections.', answer: 210, difficulty: 'Easy' },
    { title: 'Repeated-letter arrangements', prompt: 'How many distinct arrangements are there of the letters in BALLOON? Box the integer.', answer: 1260, difficulty: 'Medium' },
    { title: 'Binary strings', prompt: 'How many binary strings of length 8 contain exactly three 1s? Box the count.', answer: 56, difficulty: 'Easy' },
    { title: 'Identical candies', prompt: 'Five identical candies are distributed among three children, allowing empty shares. How many distributions are possible? Box the count.', answer: 21, difficulty: 'Medium' },
    { title: 'Words beginning with A', prompt: 'Using distinct letters A, B, C, D, E, how many four-letter words begin with A and repeat no letter? Box the count.', answer: 24, difficulty: 'Medium' },
    { title: 'Handshake count', prompt: 'Twelve people each shake hands once with every other person. How many handshakes occur? Box the total.', answer: 66, difficulty: 'Easy' },
    { title: 'Subset count', prompt: 'How many subsets, including the empty set, does a seven-element set have? Box the number.', answer: 128, difficulty: 'Easy' },
    { title: 'Committee and president', prompt: 'From eight candidates, choose a three-member committee and then choose a president from the five remaining candidates. How many outcomes are possible? Box the count.', answer: 280, difficulty: 'Medium' },
    { title: 'Distinct-digit PINs', prompt: 'How many five-digit PINs use five distinct digits, with 0–9 available and no leading zero? Box the count.', answer: 27216, difficulty: 'Medium' },
    { title: 'Rectangle area', prompt: 'A rectangle is 18 units long and 27 units wide. What is its area? Box the integer.', answer: 486, difficulty: 'Easy' },
    { title: 'Circle circumference', prompt: 'Using π = 22/7, find the circumference of a circle with radius 14. Box the integer.', answer: 88, difficulty: 'Easy' },
    { title: 'Triangle area', prompt: 'A triangle has base 24 and height 15. What is its area? Box the integer.', answer: 180, difficulty: 'Easy' },
    { title: 'Missing hypotenuse', prompt: 'A right triangle has legs 9 and 12. What is the length of its hypotenuse? Box the integer.', answer: 15, difficulty: 'Easy' },
    { title: 'Cube volume', prompt: 'What is the volume of a cube with side length 11? Box the integer.', answer: 1331, difficulty: 'Easy' },
    { title: 'Long right triangle', prompt: 'A right triangle has perpendicular legs 20 and 21. Find its hypotenuse and box the integer.', answer: 29, difficulty: 'Medium' },
    { title: 'Hexagon perimeter', prompt: 'A regular hexagon has side length 8. What is its perimeter? Box the integer.', answer: 48, difficulty: 'Easy' },
    { title: 'Square from diagonal', prompt: 'A square has diagonal 10√2. What is its area? Box the integer.', answer: 100, difficulty: 'Medium' },
    { title: 'Circle area', prompt: 'Using π = 22/7, find the area of a circle with radius 7. Box the integer.', answer: 154, difficulty: 'Easy' },
    { title: 'Trapezoid area', prompt: 'A trapezoid has parallel sides 12 and 20 and height 9. What is its area? Box the integer.', answer: 144, difficulty: 'Easy' },
    // A single arithmetic-sequence formula evaluation is Easy even though it
    // appears in the final block; ordinal position does not determine label.
    { title: 'Arithmetic sequence', prompt: 'An arithmetic sequence starts at 7 and has common difference 6. What is its 20th term? Box the integer.', answer: 121, difficulty: 'Easy' },
    { title: 'Geometric sequence', prompt: 'A geometric sequence starts at 3 and has ratio 2. What is its sixth term? Box the integer.', answer: 96, difficulty: 'Easy' },
    { title: 'Triangular sum', prompt: 'Find 1 + 2 + ... + 30. Give the sum in \\boxed{...}.', answer: 465, difficulty: 'Medium' },
    { title: 'Linear equation', prompt: 'Solve 3x + 7 = 40 for x and box the integer value.', answer: 11, difficulty: 'Easy' },
    { title: 'Distributive equation', prompt: 'Solve 5(2x − 3) = 4x + 27 for x. Box the integer solution.', answer: 7, difficulty: 'Medium' },
    { title: 'Larger quadratic root', prompt: 'For x^2 − 13x + 42 = 0, what is the larger root? Box the integer.', answer: 7, difficulty: 'Medium' },
    { title: 'Quadratic sequence', prompt: 'The sequence 2, 6, 12, 20, 30, ... has nth term n(n + 1). What is the 10th term? Box the integer.', answer: 110, difficulty: 'Easy' },
    { title: 'Geometric sum', prompt: 'Evaluate 1 + 2 + 4 + ... + 512, where every term is twice the previous one. Box the sum.', answer: 1023, difficulty: 'Medium' },
    { title: 'Power inverse', prompt: 'Find the positive integer x for which 2^x = 1024. Box x.', answer: 10, difficulty: 'Easy' },
    { title: 'System product via difference', prompt: 'If x + y = 20 and x − y = 6, what is x^2 − y^2? Box the integer.', answer: 120, difficulty: 'Medium' },
] as const;
