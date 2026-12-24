import { exactMultilineAnswerGrader } from '../shared';
import type { TruthDifficulty, TruthQuestionDefinition } from '../../truth/types';

interface RustKnownAnswerSpec {
    id: string;
    title: string;
    source: string;
    answer: string;
    difficulty?: TruthDifficulty;
}

const rustMain = (body: string): string => `fn main() {\n${body}\n}`;

// Rust additions use complete programs and exact printed output. They are
// reasoning tasks only: the plugin does not invoke rustc or a Rust runtime.
export const rustAdditionSpecs: readonly RustKnownAnswerSpec[] = [
    // Slices, ranges, and iterator adapters.
    {
        id: 'rust-vector-slice',
        title: 'Rust vector slice',
        difficulty: 'Easy',
        source: rustMain(`    let values = vec![0, 1, 2, 3, 4, 5];
    let slice = &values[1..6];
    println!("{:?}", slice);`),
        answer: '[1, 2, 3, 4, 5]',
    },
    {
        id: 'rust-range-square-even',
        title: 'Rust inclusive range squares',
        difficulty: 'Medium',
        source: rustMain(`    let values: Vec<i32> = (1..=4)
        .filter(|value| *value % 2 == 0)
        .map(|value| value * value)
        .collect();
    println!("{:?}", values);`),
        answer: '[4, 16]',
    },
    {
        id: 'rust-array-iter-sum',
        title: 'Rust array iterator sum',
        difficulty: 'Easy',
        source: rustMain(`    let values = [2, 3, 5];
    let sum: i32 = values.iter().copied().sum();
    println!("{}", sum);`),
        answer: '10',
    },
    // Ordered and hashed collections.
    {
        id: 'rust-hashmap-entry',
        title: 'Rust HashMap entry counts',
        difficulty: 'Medium',
        source: rustMain(`    use std::collections::HashMap;
    let mut counts = HashMap::new();
    for key in ["a", "b", "a"] {
        *counts.entry(key).or_insert(0) += 1;
    }
    println!("{} {}", counts.get("a").copied().unwrap(), counts.get("b").copied().unwrap());`),
        answer: '2 1',
    },
    {
        id: 'rust-btree-map-keys',
        title: 'Rust BTreeMap key order',
        difficulty: 'Medium',
        source: rustMain(`    use std::collections::BTreeMap;
    let mut map = BTreeMap::new();
    map.insert("b", 2);
    map.insert("a", 1);
    let keys: Vec<&str> = map.keys().copied().collect();
    println!("{:?}", keys);`),
        answer: '["a", "b"]',
    },
    // Vector and String mutation.
    {
        id: 'rust-vector-push-pop',
        title: 'Rust vector push and pop',
        difficulty: 'Easy',
        source: rustMain(`    let mut values = vec![1, 2];
    values.push(3);
    let removed = values.pop().unwrap();
    println!("{} {:?}", removed, values);`),
        answer: '3 [1, 2]',
    },
    {
        id: 'rust-string-mutation',
        title: 'Rust String mutation',
        difficulty: 'Easy',
        source: rustMain(`    let mut text = String::from("ab");
    text.push('c');
    text.push_str("de");
    println!("{}", text);`),
        answer: 'abcde',
    },
    {
        id: 'rust-string-split-debug',
        title: 'Rust split empty field',
        difficulty: 'Medium',
        source: rustMain(`    let parts: Vec<&str> = "a,b,,c".split(',').collect();
    println!("{:?}", parts);`),
        answer: '["a", "b", "", "c"]',
    },
    {
        id: 'rust-char-count',
        title: 'Rust character count',
        difficulty: 'Easy',
        source: rustMain(`    let count = "aab".chars().filter(|character| *character == 'a').count();
    println!("{}", count);`),
        answer: '2',
    },
    // Option and Result combinators.
    {
        id: 'rust-option-unwrap-or',
        title: 'Rust Option unwrap or',
        difficulty: 'Easy',
        source: rustMain(`    let value: Option<i32> = None;
    println!("{}", value.unwrap_or(9));`),
        answer: '9',
    },
    {
        id: 'rust-option-map',
        title: 'Rust Option map',
        difficulty: 'Easy',
        source: rustMain(`    let value = Some(4);
    println!("{}", value.map(|number| number * 3).unwrap());`),
        answer: '12',
    },
    {
        id: 'rust-result-match',
        title: 'Rust Result match',
        difficulty: 'Medium',
        source: rustMain(`    let result: Result<i32, &str> = Err("bad");
    match result {
        Ok(value) => println!("{}", value),
        Err(error) => println!("error: {}", error),
    }`),
        answer: 'error: bad',
    },
    {
        id: 'rust-result-parse-unwrap',
        title: 'Rust parse and unwrap or',
        difficulty: 'Medium',
        source: `fn parse(text: &str) -> Result<i32, std::num::ParseIntError> {
    text.parse()
}
fn main() {
    println!("{}", parse("13").unwrap_or(0));
}`,
        answer: '13',
    },
    {
        id: 'rust-option-and-then',
        title: 'Rust Option and then',
        difficulty: 'Medium',
        source: rustMain(`    let value = Some(2).and_then(|number| {
        if number > 1 { Some(number * 3) } else { None }
    });
    println!("{:?}", value);`),
        answer: 'Some(6)',
    },
    // Pattern matching and loops.
    {
        id: 'rust-if-let',
        title: 'Rust if let binding',
        difficulty: 'Easy',
        source: rustMain(`    let value = Some(7);
    if let Some(number) = value {
        println!("{}", number);
    } else {
        println!("none");
    }`),
        answer: '7',
    },
    {
        id: 'rust-match-guard',
        title: 'Rust match guard',
        difficulty: 'Medium',
        source: rustMain(`    let number = 3;
    match number {
        0 => println!("zero"),
        value if value % 2 == 1 => println!("odd"),
        _ => println!("even"),
    }`),
        answer: 'odd',
    },
    {
        id: 'rust-loop-break',
        title: 'Rust loop break',
        difficulty: 'Easy',
        source: rustMain(`    let mut number = 0;
    loop {
        number += 1;
        if number == 4 { break; }
    }
    println!("{}", number);`),
        answer: '4',
    },
    {
        id: 'rust-while-let-pop',
        title: 'Rust while let pop',
        difficulty: 'Medium',
        source: rustMain(`    let mut values = vec![1, 2];
    while let Some(value) = values.pop() {
        println!("{}", value);
    }`),
        answer: '2\n1',
    },
    {
        id: 'rust-range-for-continue',
        title: 'Rust range for continue',
        difficulty: 'Easy',
        source: rustMain(`    for number in 1..=3 {
        if number == 2 { continue; }
        println!("{}", number);
    }`),
        answer: '1\n3',
    },
    // Closures and borrowing.
    {
        id: 'rust-closure-move',
        title: 'Rust move closure',
        difficulty: 'Medium',
        source: rustMain(`    let base = 20;
    let add = move |value| value + base;
    println!("{}", add(2));`),
        answer: '22',
    },
    {
        id: 'rust-closure-mut-borrow',
        title: 'Rust mutable closure borrow',
        difficulty: 'Hard',
        source: rustMain(`    let mut total = 0;
    {
        let mut add = |value| total += value;
        add(2);
        add(3);
    }
    println!("{}", total);`),
        answer: '5',
    },
    {
        id: 'rust-function-reference',
        title: 'Rust function reference parameter',
        difficulty: 'Easy',
        source: `fn double(value: &i32) -> i32 { *value * 2 }
fn main() {
    let number = 3;
    println!("{}", double(&number));
}`,
        answer: '6',
    },
    {
        id: 'rust-mutable-borrow',
        title: 'Rust mutable index borrow',
        difficulty: 'Medium',
        source: rustMain(`    let mut values = vec![1, 2, 3];
    {
        let first = &mut values[0];
        *first += 4;
    }
    println!("{:?}", values);`),
        answer: '[5, 2, 3]',
    },
    {
        id: 'rust-borrow-after-len',
        title: 'Rust borrow after length',
        difficulty: 'Easy',
        source: rustMain(`    let text = String::from("hello");
    let length = text.len();
    println!("{} {}", length, text);`),
        answer: '5 hello',
    },
    {
        id: 'rust-clone-drop',
        title: 'Rust clone before drop',
        difficulty: 'Medium',
        source: rustMain(`    let original = String::from("x");
    let copied = original.clone();
    drop(original);
    println!("{}", copied);`),
        answer: 'x',
    },
    // User-defined types and traits.
    {
        id: 'rust-struct-update',
        title: 'Rust struct update syntax',
        difficulty: 'Medium',
        source: `#[derive(Clone, Copy)]
struct Point { x: i32, y: i32 }
fn main() {
    let original = Point { x: 1, y: 2 };
    let updated = Point { x: 9, ..original };
    println!("{} {}", updated.x, updated.y);
}`,
        answer: '9 2',
    },
    {
        id: 'rust-enum-match',
        title: 'Rust enum match',
        difficulty: 'Easy',
        source: `enum Choice { First, Second }
fn main() {
    let choice = Choice::Second;
    match choice {
        Choice::First => println!("first"),
        Choice::Second => println!("second"),
    }
}`,
        answer: 'second',
    },
    {
        id: 'rust-trait-impl',
        title: 'Rust trait implementation',
        difficulty: 'Hard',
        source: `trait Describe {
    fn describe(&self) -> &'static str;
}
struct Item;
impl Describe for Item {
    fn describe(&self) -> &'static str { "item" }
}
fn main() {
    println!("{}", Item.describe());
}`,
        answer: 'item',
    },
];

const rustOutputPrompt = (source: string): string =>
    `\`\`\`rust\n${source}\n\`\`\`\n\nWhat exact output does this program produce? Return only the printed text without the final line terminator, with no code fence or explanation. Separate multiple output lines with actual line breaks or the literal "\\n" escape (backslash followed by n). This is known-answer reasoning; Rust is not executed.`;

export const rustAdditionQuestions = (): TruthQuestionDefinition[] =>
    rustAdditionSpecs.map((spec) => ({
        id: spec.id,
        title: spec.title,
        prompt: rustOutputPrompt(spec.source),
        difficulty: spec.difficulty ?? 'Easy',
        answer: spec.answer,
        execution: 'plugin',
        grader: exactMultilineAnswerGrader(spec.answer),
    }));
