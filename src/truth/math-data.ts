import type { TruthDifficulty } from './types';

// Original integer-answer problems. Answers are stored only in grader metadata;
// prompts contain no boxed answers or solution hints that give them away.
export interface MathTaskSpec {
    title: string;
    prompt: string;
    answer: number;
    // All shipped items use the Hard difficulty label.
    difficulty: TruthDifficulty;
}

// Each row is an independently authored integer problem. The five blocks cover
// arithmetic, number theory, combinatorics, geometry, and sequences/algebra.
export const MATH_TASK_SPECS: readonly MathTaskSpec[] = [
    { title: 'Arithmetic blend', prompt: 'Compute 37 × 18 + 42. Give only the integer in a final \\boxed{...}.', answer: 708, difficulty: 'Hard' },
    { title: 'Signed year arithmetic', prompt: 'Evaluate 2024 − 1987 + 315 and place the resulting integer in \\boxed{...}.', answer: 352, difficulty: 'Hard' },
    { title: 'Fraction before subtraction', prompt: 'Find (125 + 75) ÷ 4 − 13. Return the exact integer in \\boxed{...}.', answer: 37, difficulty: 'Hard' },
    { title: 'Products and quotient', prompt: 'Calculate 16 × 9 − 144 ÷ 6. The answer is an integer; box it.', answer: 120, difficulty: 'Hard' },
    { title: 'Difference of close squares', prompt: 'Evaluate 99 × 101 − 9999 and write the integer result as \\boxed{...}.', answer: 0, difficulty: 'Hard' },
    { title: 'Four-number sum', prompt: 'Add 73, 89, 121, and 46. Give the total in the last \\boxed{...}.', answer: 329, difficulty: 'Hard' },
    { title: 'Repeated halving', prompt: 'Compute 256 ÷ 2 ÷ 4, evaluating left to right, and box the integer.', answer: 32, difficulty: 'Hard' },
    { title: 'Cube quotient', prompt: 'Find 8^3 ÷ 16 and return the exact integer in \\boxed{...}.', answer: 32, difficulty: 'Hard' },
    { title: 'Percentage plus constant', prompt: 'Take 45% of 240 and add 17. Box the resulting integer.', answer: 125, difficulty: 'Hard' },
    { title: 'Square difference quotient', prompt: 'Compute (17^2 − 13^2) ÷ 8. The quotient is an integer; box it.', answer: 15, difficulty: 'Hard' },
    { title: 'Greatest common divisor', prompt: 'Find gcd(252, 198). Give the greatest common divisor in \\boxed{...}.', answer: 18, difficulty: 'Hard' },
    { title: 'Least common multiple', prompt: 'Determine lcm(18, 45) and box the exact integer.', answer: 90, difficulty: 'Hard' },
    // The two simultaneous congruences require a CRT-style search or substitution.
    { title: 'Simultaneous remainders', prompt: 'Find the smallest positive integer n such that n leaves remainder 3 when divided by 7 and remainder 4 when divided by 11. Box n.', answer: 59, difficulty: 'Hard' },
    { title: 'Counting divisors', prompt: 'How many positive divisors does 360 have? Return the count in \\boxed{...}.', answer: 24, difficulty: 'Hard' },
    { title: 'Digit sum', prompt: 'What is the sum of the decimal digits of 987654321? Box the integer.', answer: 45, difficulty: 'Hard' },
    { title: 'Prime below fifty', prompt: 'Find the largest prime number less than or equal to 50 and box it.', answer: 47, difficulty: 'Hard' },
    { title: 'Powers sum', prompt: 'Evaluate 2^10 + 3^5 and put the integer result in \\boxed{...}.', answer: 1267, difficulty: 'Hard' },
    { title: 'Division remainder', prompt: 'What remainder does 2025 leave when divided by 37? Box the remainder.', answer: 27, difficulty: 'Hard' },
    { title: 'Divisible by six or nine', prompt: 'Count the integers from 1 through 100 that are divisible by 6 or 9 (including both). Box the count.', answer: 22, difficulty: 'Hard' },
    { title: 'Twelve divisors', prompt: 'Find the smallest positive integer having exactly 12 positive divisors. Box that integer.', answer: 60, difficulty: 'Hard' },
    { title: 'Three-digit codes', prompt: 'How many three-digit codes can be made from digits 1 through 9 without repeating a digit? Box the count.', answer: 504, difficulty: 'Hard' },
    { title: 'Four-person selection', prompt: 'In how many ways can 4 people be chosen from a group of 10? Box the number of selections.', answer: 210, difficulty: 'Hard' },
    { title: 'Repeated-letter arrangements', prompt: 'How many distinct arrangements are there of the letters in BALLOON? Box the integer.', answer: 1260, difficulty: 'Hard' },
    { title: 'Binary strings', prompt: 'How many binary strings of length 8 contain exactly three 1s? Box the count.', answer: 56, difficulty: 'Hard' },
    { title: 'Identical candies', prompt: 'Five identical candies are distributed among three children, allowing empty shares. How many distributions are possible? Box the count.', answer: 21, difficulty: 'Hard' },
    { title: 'Words beginning with A', prompt: 'Using distinct letters A, B, C, D, E, how many four-letter words begin with A and repeat no letter? Box the count.', answer: 24, difficulty: 'Hard' },
    { title: 'Handshake count', prompt: 'Twelve people each shake hands once with every other person. How many handshakes occur? Box the total.', answer: 66, difficulty: 'Hard' },
    { title: 'Subset count', prompt: 'How many subsets, including the empty set, does a seven-element set have? Box the number.', answer: 128, difficulty: 'Hard' },
    { title: 'Committee and president', prompt: 'From eight candidates, choose a three-member committee and then choose a president from the five remaining candidates. How many outcomes are possible? Box the count.', answer: 280, difficulty: 'Hard' },
    { title: 'Distinct-digit PINs', prompt: 'How many five-digit PINs use five distinct digits, with 0–9 available and no leading zero? Box the count.', answer: 27216, difficulty: 'Hard' },
    { title: 'Rectangle area', prompt: 'A rectangle is 18 units long and 27 units wide. What is its area? Box the integer.', answer: 486, difficulty: 'Hard' },
    { title: 'Circle circumference', prompt: 'Using π = 22/7, find the circumference of a circle with radius 14. Box the integer.', answer: 88, difficulty: 'Hard' },
    { title: 'Triangle area', prompt: 'A triangle has base 24 and height 15. What is its area? Box the integer.', answer: 180, difficulty: 'Hard' },
    { title: 'Missing hypotenuse', prompt: 'A right triangle has legs 9 and 12. What is the length of its hypotenuse? Box the integer.', answer: 15, difficulty: 'Hard' },
    { title: 'Cube volume', prompt: 'What is the volume of a cube with side length 11? Box the integer.', answer: 1331, difficulty: 'Hard' },
    { title: 'Long right triangle', prompt: 'A right triangle has perpendicular legs 20 and 21. Find its hypotenuse and box the integer.', answer: 29, difficulty: 'Hard' },
    { title: 'Hexagon perimeter', prompt: 'A regular hexagon has side length 8. What is its perimeter? Box the integer.', answer: 48, difficulty: 'Hard' },
    { title: 'Square from diagonal', prompt: 'A square has diagonal 10√2. What is its area? Box the integer.', answer: 100, difficulty: 'Hard' },
    { title: 'Circle area', prompt: 'Using π = 22/7, find the area of a circle with radius 7. Box the integer.', answer: 154, difficulty: 'Hard' },
    { title: 'Trapezoid area', prompt: 'A trapezoid has parallel sides 12 and 20 and height 9. What is its area? Box the integer.', answer: 144, difficulty: 'Hard' },
    { title: 'Arithmetic sequence', prompt: 'An arithmetic sequence starts at 7 and has common difference 6. What is its 20th term? Box the integer.', answer: 121, difficulty: 'Hard' },
    { title: 'Geometric sequence', prompt: 'A geometric sequence starts at 3 and has ratio 2. What is its sixth term? Box the integer.', answer: 96, difficulty: 'Hard' },
    { title: 'Triangular sum', prompt: 'Find 1 + 2 + ... + 30. Give the sum in \\boxed{...}.', answer: 465, difficulty: 'Hard' },
    { title: 'Linear equation', prompt: 'Solve 3x + 7 = 40 for x and box the integer value.', answer: 11, difficulty: 'Hard' },
    { title: 'Distributive equation', prompt: 'Solve 5(2x − 3) = 4x + 27 for x. Box the integer solution.', answer: 7, difficulty: 'Hard' },
    { title: 'Larger quadratic root', prompt: 'For x^2 − 13x + 42 = 0, what is the larger root? Box the integer.', answer: 7, difficulty: 'Hard' },
    { title: 'Quadratic sequence', prompt: 'The sequence 2, 6, 12, 20, 30, ... has nth term n(n + 1). What is the 10th term? Box the integer.', answer: 110, difficulty: 'Hard' },
    { title: 'Geometric sum', prompt: 'Evaluate 1 + 2 + 4 + ... + 512, where every term is twice the previous one. Box the sum.', answer: 1023, difficulty: 'Hard' },
    { title: 'Power inverse', prompt: 'Find the positive integer x for which 2^x = 1024. Box x.', answer: 10, difficulty: 'Hard' },
    { title: 'System product via difference', prompt: 'If x + y = 20 and x − y = 6, what is x^2 − y^2? Box the integer.', answer: 120, difficulty: 'Hard' },
] as const;
