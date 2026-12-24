import { exactMultilineAnswerGrader } from '../shared';
import type { TruthDifficulty, TruthQuestionDefinition } from '../../truth/types';

interface JavaKnownAnswerSpec {
    id: string;
    title: string;
    source: string;
    answer: string;
    difficulty?: TruthDifficulty;
}

const javaProgram = (body: string, ...imports: string[]): string => {
    // Statement-only bodies get a main method; entries that already declare
    // methods or a main method are used as complete class bodies instead.
    const classBody = body.includes('public static void main')
        ? body
        : `    public static void main(String[] args) {\n${body.replace(/^/gm, '    ')}\n    }`;
    return `${imports.map((statement) => `${statement}\n`).join('')}class Demo {\n${classBody}\n}`;
};

// Java additions are complete source snippets with exact stdout answers. The
// plugin performs known-answer reasoning and never invokes javac or a JVM.
export const javaAdditionSpecs: readonly JavaKnownAnswerSpec[] = [
    // Arrays and collection mutation.
    {
        id: 'java-array-copy',
        title: 'Java array copy',
        difficulty: 'Easy',
        source: javaProgram(`    int[] values = {1, 2, 3};
    int[] copy = Arrays.copyOf(values, 4);
    copy[3] = 4;
    System.out.println(copy[2] + " " + copy[3]);`, 'import java.util.Arrays;'),
        answer: '3 4',
    },
    {
        id: 'java-array-fill',
        title: 'Java array fill',
        difficulty: 'Easy',
        source: javaProgram(`    int[] values = new int[3];
    Arrays.fill(values, 2);
    values[1] = 5;
    System.out.println(Arrays.toString(values));`, 'import java.util.Arrays;'),
        answer: '[2, 5, 2]',
    },
    {
        id: 'java-list-mutation',
        title: 'Java list insertion and removal',
        difficulty: 'Medium',
        source: javaProgram(`    List<Integer> values = new ArrayList<>(Arrays.asList(1, 2, 3));
    values.add(1, 4);
    values.remove(Integer.valueOf(2));
    System.out.println(values);`,
        'import java.util.ArrayList;',
        'import java.util.Arrays;',
        'import java.util.List;'),
        answer: '[1, 4, 3]',
    },
    {
        id: 'java-list-iterator',
        title: 'Java list iterator',
        difficulty: 'Medium',
        source: javaProgram(`    List<String> values = new ArrayList<>(Arrays.asList("a", "b", "c"));
    Iterator<String> iterator = values.iterator();
    iterator.next();
    while (iterator.hasNext()) {
        System.out.println(iterator.next());
    }`,
        'import java.util.ArrayList;',
        'import java.util.Arrays;',
        'import java.util.Iterator;',
        'import java.util.List;'),
        answer: 'b\nc',
    },
    {
        id: 'java-hashmap-merge',
        title: 'Java HashMap merge',
        difficulty: 'Medium',
        source: javaProgram(`    Map<String, Integer> counts = new HashMap<>();
    counts.merge("a", 1, Integer::sum);
    counts.merge("a", 2, Integer::sum);
    System.out.println(counts.get("a"));`,
        'import java.util.HashMap;',
        'import java.util.Map;'),
        answer: '3',
    },
    {
        id: 'java-treemap-order',
        title: 'Java TreeMap key order',
        difficulty: 'Medium',
        source: javaProgram(`    Map<String, Integer> values = new TreeMap<>();
    values.put("b", 2);
    values.put("a", 1);
    System.out.println(String.join(",", values.keySet()));`,
        'import java.util.Map;',
        'import java.util.TreeMap;'),
        answer: 'a,b',
    },
    {
        id: 'java-set-union',
        title: 'Java set union and sorted output',
        difficulty: 'Medium',
        source: javaProgram(`    Set<Integer> values = new HashSet<>(Arrays.asList(2, 4, 4, 6));
    values.addAll(Arrays.asList(6, 8));
    System.out.println(new TreeSet<>(values));`,
        'import java.util.Arrays;',
        'import java.util.HashSet;',
        'import java.util.Set;',
        'import java.util.TreeSet;'),
        answer: '[2, 4, 6, 8]',
    },
    // String and method semantics.
    {
        id: 'java-stringbuilder',
        title: 'Java StringBuilder chaining',
        difficulty: 'Easy',
        source: javaProgram(`    StringBuilder text = new StringBuilder("ab");
    text.append("c").append(4);
    System.out.println(text);`),
        answer: 'abc4',
    },
    {
        id: 'java-string-substring',
        title: 'Java substring and charAt',
        difficulty: 'Easy',
        source: javaProgram(`    String text = "abcdef";
    System.out.println(text.substring(1, 4) + text.charAt(5));`),
        answer: 'bcdf',
    },
    {
        id: 'java-varargs',
        title: 'Java varargs sum',
        difficulty: 'Medium',
        source: javaProgram(`    static int sum(int... values) {
        int total = 0;
        for (int value : values) total += value;
        return total;
    }
    public static void main(String[] args) {
        System.out.println(sum(2, 3, 4));
    }`),
        answer: '9',
    },
    {
        id: 'java-method-overload',
        title: 'Java method overload resolution',
        difficulty: 'Medium',
        source: javaProgram(`    static String pick(int value) { return "int"; }
    static String pick(String value) { return "string"; }
    public static void main(String[] args) {
        System.out.println(pick("x") + pick(2));
    }`),
        answer: 'stringint',
    },
    {
        id: 'java-recursion',
        title: 'Java recursive factorial',
        difficulty: 'Medium',
        source: javaProgram(`    static int factorial(int number) {
        return number <= 1 ? 1 : number * factorial(number - 1);
    }
    public static void main(String[] args) {
        System.out.println(factorial(5));
    }`),
        answer: '120',
    },
    {
        id: 'java-static-instance',
        title: 'Java static and instance state',
        difficulty: 'Medium',
        source: javaProgram(`    static int count = 0;
    int value;
    Demo() { value = ++count; }
    public static void main(String[] args) {
        Demo first = new Demo();
        Demo second = new Demo();
        System.out.println(first.value + " " + second.value);
    }`),
        answer: '1 2',
    },
    // Equality, conversion, and exceptions.
    {
        id: 'java-equals-identity',
        title: 'Java equals versus identity',
        difficulty: 'Medium',
        source: javaProgram(`    String first = new String("x");
    String second = new String("x");
    System.out.println(first.equals(second) + ":" + (first == second));`),
        answer: 'true:false',
    },
    {
        id: 'java-number-conversion',
        title: 'Java numeric conversion',
        difficulty: 'Easy',
        source: javaProgram(`    int number = Integer.parseInt("12");
    int digit = Character.getNumericValue('A');
    System.out.println(number + digit);`),
        answer: '22',
    },
    {
        id: 'java-unboxing',
        title: 'Java Integer unboxing',
        difficulty: 'Easy',
        source: javaProgram(`    Integer boxed = Integer.valueOf("12");
    int number = boxed;
    System.out.println(number);`),
        answer: '12',
    },
    {
        id: 'java-try-finally',
        title: 'Java catch and finally output',
        difficulty: 'Medium',
        source: javaProgram(`    try {
        int number = Integer.parseInt("x");
        System.out.println(number);
    } catch (NumberFormatException error) {
        System.out.println("bad");
    } finally {
        System.out.println("done");
    }`),
        answer: 'bad\ndone',
    },
    {
        id: 'java-custom-exception',
        title: 'Java exception message',
        difficulty: 'Medium',
        source: javaProgram(`    static void check(int number) {
        if (number < 0) throw new IllegalArgumentException("negative");
    }
    public static void main(String[] args) {
        try {
            check(-1);
        } catch (IllegalArgumentException error) {
            System.out.println(error.getMessage());
        }
    }`),
        answer: 'negative',
    },
    {
        id: 'java-array-bounds',
        title: 'Java array bounds exception',
        difficulty: 'Easy',
        source: javaProgram(`    String[] values = {"x"};
    try {
        System.out.println(values[1]);
    } catch (ArrayIndexOutOfBoundsException error) {
        System.out.println("missing");
    }`),
        answer: 'missing',
    },
    // Control flow and iteration.
    {
        id: 'java-switch',
        title: 'Java switch selection',
        difficulty: 'Easy',
        source: javaProgram(`    int number = 2;
    switch (number) {
        case 1:
            System.out.println("one");
            break;
        case 2:
            System.out.println("two");
            break;
        default:
            System.out.println("other");
    }`),
        answer: 'two',
    },
    {
        id: 'java-loop-continue',
        title: 'Java loop continue',
        difficulty: 'Easy',
        source: javaProgram(`    for (int number = 0; number < 4; number++) {
        if (number == 2) continue;
        System.out.println(number);
    }`),
        answer: '0\n1\n3',
    },
    {
        id: 'java-enhanced-for',
        title: 'Java enhanced for sum',
        difficulty: 'Easy',
        source: javaProgram(`    int total = 0;
    for (int value : new int[]{3, 5, 7}) total += value;
    System.out.println(total);`),
        answer: '15',
    },
    // Lambdas, streams, and generics.
    {
        id: 'java-lambda-sort',
        title: 'Java lambda comparator sort',
        difficulty: 'Medium',
        source: javaProgram(`    List<String> values = new ArrayList<>(Arrays.asList("bbb", "a", "cc"));
    values.sort((first, second) -> Integer.compare(first.length(), second.length()));
    System.out.println(values);`,
        'import java.util.ArrayList;',
        'import java.util.Arrays;',
        'import java.util.List;'),
        answer: '[a, cc, bbb]',
    },
    {
        id: 'java-stream-filter',
        title: 'Java stream filter count',
        difficulty: 'Medium',
        source: javaProgram(`    List<Integer> values = Arrays.asList(1, 2, 3, 4);
    long count = values.stream().filter(value -> value % 2 == 0).count();
    System.out.println(count);`,
        'import java.util.Arrays;',
        'import java.util.List;'),
        answer: '2',
    },
    {
        id: 'java-stream-map-collect',
        title: 'Java stream map collect',
        difficulty: 'Hard',
        source: javaProgram(`    List<String> values = Arrays.asList("a", "bb");
    List<Integer> lengths = values.stream()
        .map(String::length)
        .collect(Collectors.toList());
    System.out.println(lengths);`,
        'import java.util.Arrays;',
        'import java.util.List;',
        'import java.util.stream.Collectors;'),
        answer: '[1, 2]',
    },
    {
        id: 'java-generic-method',
        title: 'Java generic method',
        difficulty: 'Medium',
        source: javaProgram(`    static <T> T first(T[] values) { return values[0]; }
    public static void main(String[] args) {
        System.out.println(first(new String[]{"generic", "ignored"}));
    }`),
        answer: 'generic',
    },
    // Enum and interface features.
    {
        id: 'java-enum-ordinal',
        title: 'Java enum ordinal',
        difficulty: 'Easy',
        source: javaProgram(`    enum Mode { FAST, SLOW }
    public static void main(String[] args) {
        System.out.println(Mode.FAST.ordinal());
    }`),
        answer: '0',
    },
    {
        id: 'java-interface-default',
        title: 'Java interface default method',
        difficulty: 'Medium',
        source: `interface Named {
    default String name() { return "named"; }
}
class Demo implements Named {
    public static void main(String[] args) {
        System.out.println(new Demo().name());
    }
}`,
        answer: 'named',
    },
];

const javaOutputPrompt = (source: string): string =>
    `\`\`\`java\n${source}\n\`\`\`\n\nWhat exact output does this program produce? Return only the printed text without the final line terminator, with no code fence or explanation. Separate multiple output lines with actual line breaks or the literal "\\n" escape (backslash followed by n). This is known-answer reasoning; Java is not executed.`;

export const javaAdditionQuestions = (): TruthQuestionDefinition[] =>
    javaAdditionSpecs.map((spec) => ({
        id: spec.id,
        title: spec.title,
        prompt: javaOutputPrompt(spec.source),
        difficulty: spec.difficulty ?? 'Easy',
        answer: spec.answer,
        execution: 'plugin',
        grader: exactMultilineAnswerGrader(spec.answer),
    }));
