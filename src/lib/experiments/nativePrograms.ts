import { programFoundation, programFoundations } from "./programFoundations";

const advancedPrograms = [
  {
    id: "python-nested-copy", space: "programming", view: "program", language: "Python",
    title: "嵌套列表与共享对象", english: "Nested lists and shared objects",
    description: "改动副本中的一格，观察原表是否变化。用对象编号核实两层列表分别与谁共享。",
    englishDescription: "Change a cell in a copied list. Inspect the outer and inner object identities to find which list also changes.",
    runtime: "CPython 3.11", topicIds: ["python-aliasing"],
    steps: ["选择浅拷贝，观察改写前后的两张表。", "逐步查看 source、result 和两个内层列表的对象编号。", "选择逐行复制。预判原表内容，再运行比较。"],
    stepsEn: ["Run the shallow copy and inspect both tables.", "Compare the outer and inner list IDs step by step.", "Copy each row. Predict the original table, then rerun."],
  },
  {
    id: "cpp-scope-destruction", space: "programming", view: "program", language: "C++",
    title: "对象作用域与析构顺序", english: "Object scope and destruction order",
    description: "构造两个局部对象。调整内层作用域，观察析构函数在检查点之前还是之后执行。",
    englishDescription: "Construct two local objects. Change the inner scope and observe when each destructor runs relative to the checkpoint.",
    runtime: "Clang 14 / GDB", topicIds: ["cpp-raii"],
    steps: ["运行嵌套作用域，读出构造和析构的次序。", "拖动时间轴，在构造函数与析构函数中找到 this。", "改用同一作用域，再比较检查点和析构消息。"],
    stepsEn: ["Run nested scopes and inspect the constructor and destructor order.", "Scrub the trace to inspect this inside both member functions.", "Put both objects in one scope. Compare the checkpoint and destructor messages."],
  },
  {
    id: "c-struct-array-stride", space: "programming", view: "program", language: "C",
    title: "结构体字段与数组步长", english: "Structure layout and array stride",
    description: "对调字段顺序，实测成员偏移、结构体大小和数组相邻元素的地址间距。",
    englishDescription: "Reorder structure members. Measure their offsets, the structure size and the byte distance between adjacent array elements.",
    runtime: "Clang 14 / GDB", topicIds: ["c-struct-padding-serialization"],
    steps: ["读出三个成员在本机运行器中的偏移。", "在内存视图找到 first 和 second 指向的两个记录。", "调整字段顺序，比较结构体大小与数组步长。"],
    stepsEn: ["Read the three member offsets reported by this compiler.", "Find the two records addressed by first and second.", "Reorder the fields and compare the size and array stride."],
  },
  {
    id:"python-exception-unwind", space:"programming", view:"program", language:"Python",
    title:"异常沿调用栈传播", english:"Exception propagation and cleanup",
    description:"在内层抛出异常。用运行事件核对 finally、退出钩子与外层捕获的顺序。",
    englishDescription:"Raise an exception inside a nested call. Observe the order of finally, context cleanup and the outer handler.",
    runtime:"CPython 3.11", topicIds:["python-context-manager-exit"],
    steps:["对照正常返回和异常退出。","逐步进入 inner，观察调用栈。","比较 finally、退出钩子和捕获的先后。"],
    stepsEn:["Compare a normal return with an exceptional exit.","Step into inner and inspect the call stack.","Compare the cleanup hook, finally and the handler."],
  },
  {
    id:"cpp-virtual-dispatch", space:"programming", view:"program", language:"C++",
    title:"基类引用与虚函数派发", english:"Virtual dispatch through a base reference",
    description:"保留同一个调用点，切换实际对象。在调试栈中找到执行的覆盖函数。",
    englishDescription:"Keep one call site and change the concrete object. Locate the selected override in the measured stack.",
    runtime:"Clang 14 / GDB", topicIds:["virtual-dispatch-table-slot"],
    steps:["用 Double 对象运行一次。","在调用栈中查找 apply。","换成 Square，再看同一调用点跳到哪里。"],
    stepsEn:["Run with Double.","Inspect the apply frame in the stack.","Choose Square and inspect the same call site."],
  },
  {
    id:"c-string-terminator", space:"programming", view:"program", language:"C",
    title:"字符数组与首个终止字节", english:"Character arrays and the first terminator",
    description:"将一个字节改成 NUL。观察字符串在何处截断，以及数组内其余数据是否仍在。",
    englishDescription:"Insert a NUL byte. Observe where the C string ends and which bytes remain allocated in the array.",
    runtime:"Clang 14 / GDB",topicIds:["c-string-terminator"],
    steps:["运行完整前缀，对照容量和字符串长度。","切换提前终止，查找第一个 0。","保留终止符，改动其后的字符并复测。"],
    stepsEn:["Run the full prefix and compare capacity with length.","Insert an earlier terminator. Locate the first zero.","Edit a later character and rerun with the terminator in place."],
  },
  { id:"python-rebind-mutate",space:"programming",title:"改变量还是改对象",english:"Rebinding a name versus mutating an object",language:"Python",view:"program",runtime:"CPython 3.11",
    description:"跟踪形参和调用方列表。比较改名绑定与修改列表元素的效果。",englishDescription:"Compare assigning a new list to a parameter with mutating the caller’s list. Follow measured object identities.",
    topicIds:["python-aliasing"],steps:["调试修改元素的版本。","找到共享列表的两个名字。","切换重新绑定，再看输出。"],
    stepsEn:["Debug the mutation variant.","Find the two names for the shared list.","Switch to rebinding and compare the output."] },
] as const;

const engineNames = { python: "CPython 3.11", c: "Clang 14 / GDB", cpp: "Clang 14 / GDB" };
const languageNames = { python: "Python", c: "C", cpp: "C++" };
export const nativePrograms = [
  ...advancedPrograms,
  ...programFoundations.map(item => ({
    id: item.id, space: "programming" as const, view: "program" as const, language: languageNames[item.language],
    title: item.title[0], english: item.title[1], description: item.task[0], englishDescription: item.task[1],
    runtime: engineNames[item.language],
    topicIds: item.id === "memory-visualization" ? [item.topic, "c-pass-by-value", "recursion-stack", "runtime-factorial-return-stack-trace"] : [item.topic],
    steps: [item.task[0], "切换输入。再运行一次。", ...(item.observation ? [item.observation[0]] : [])],
    stepsEn: [item.task[1], "Change the input and run again.", ...(item.observation ? [item.observation[1]] : [])],
  })),
];

type ProgramId = (typeof advancedPrograms)[number]["id"];
type Labels = readonly [string, string];
type Exercise = {
  language: "python" | "c" | "cpp";
  variants: readonly { label: Labels; source: string; stdin?: string }[];
};

function copyLists(perRow: boolean) {
  return `source = [[1, 2], [3, 4]]
result = ${perRow ? "[row.copy() for row in source]" : "source.copy()"}
original_row = source[0]
copied_row = result[0]
result[0][0] = 9
print("outer_shared", source is result)
print("row_shared", original_row is copied_row)
print("source", source)
print("result", result)
`;
}

function scopeObjects(nested: boolean) {
  const inner = nested ? "    {\n        Token inner(2);\n    }" : "    Token inner(2);";
  return `#include <cstdio>

struct Token {
    int id;
    explicit Token(int number) : id(number) {
        std::printf("construct %d\\n", id);
    }
    ~Token() {
        std::printf("destroy %d\\n", id);
    }
};

int main() {
    Token outer(1);
${inner}
    std::puts("checkpoint");
    return 0;
}
`;
}

function layoutRecords(grouped: boolean) {
  const members = grouped ? "    int count;\n    char tag;\n    char flag;" : "    char tag;\n    int count;\n    char flag;";
  return `#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

struct Record {
${members}
};

int main(void) {
    struct Record records[2] = {0};
    struct Record *first = &records[0];
    struct Record *second = &records[1];
    first->count = 17;
    second->count = 29;
    size_t stride = (size_t)((uintptr_t)second - (uintptr_t)first);
    printf("offsets tag=%zu count=%zu flag=%zu\\n", offsetof(struct Record, tag),
           offsetof(struct Record, count), offsetof(struct Record, flag));
    printf("widths tag=%zu count=%zu flag=%zu\\n", sizeof first->tag, sizeof first->count, sizeof first->flag);
    printf("size=%zu stride=%zu\\n", sizeof(struct Record), stride);
    printf("addresses %p %p\\n", (void *)first, (void *)second);
    return 0;
}
`;
}

const exercises: Record<ProgramId, Exercise> = {
  "python-rebind-mutate": {
    language:"python",
    variants:[false,true].map(rebind => ({
      label:rebind?["重新绑定","Rebind"]:["修改元素","Mutate"],
      source:`def edit(items):
    ${rebind ? "items = [9, 2]" : "items[0] = 9"}
    return items

numbers = [1, 2]
result = edit(numbers)
print(numbers, result)
`,
    })),
  },
  "python-nested-copy": {
    language: "python",
    variants: [{label:["浅拷贝","Shallow copy"], source:copyLists(false)}, {label:["逐行复制","Copy each row"], source:copyLists(true)}],
  },
  "cpp-scope-destruction": {
    language: "cpp",
    variants: [{label:["嵌套作用域","Nested scopes"], source:scopeObjects(true)}, {label:["同一作用域","One scope"], source:scopeObjects(false)}],
  },
  "c-struct-array-stride": {
    language: "c",
    variants: [{label:["字符分列","Separated chars"], source:layoutRecords(false)}, {label:["字符相邻","Adjacent chars"], source:layoutRecords(true)}],
  },
  "python-exception-unwind":{
    language:"python",variants:[false,true].map(fails=>({label:fails?["抛出异常","Raise exception"]:["正常返回","Normal return"],source:`class Scope:
    def __enter__(self):
        print("enter")
        return self

    def __exit__(self, kind, value, trace):
        print("exit", kind.__name__ if kind else "normal")
        return False

def inner(fails):
    try:
        if fails:
            raise ValueError("invalid input")
        print("inner return")
    finally:
        print("finally")

try:
    with Scope():
        inner(${fails ? "True" : "False"})
except ValueError:
    print("caught")
print("done")
`})),
  },
  "cpp-virtual-dispatch":{
    language:"cpp",variants:[false,true].map(square=>({label:square?["平方对象","Square"]:["加倍对象","Double"],source:`#include <cstdio>

struct Operation {
    virtual int apply(int x) const = 0;
    virtual ~Operation() = default;
};
struct Double : Operation {
    int apply(int x) const override { return x + x; }
};
struct Square : Operation {
    int apply(int x) const override { return x * x; }
};
int evaluate(const Operation& operation, int value) {
    return operation.apply(value);
}
int main() {
    ${square ? "Square" : "Double"} operation;
    int answer = evaluate(operation, 5);
    std::printf("result %d\\n", answer);
    return 0;
}
`})),
  },
  "c-string-terminator":{
    language:"c",variants:[false,true].map(short=>({label:short?["提前终止","Early terminator"]:["完整前缀","Full prefix"],source:`#include <stdio.h>
#include <string.h>

int main(void) {
    char bytes[6] = {'A', 'B', 'C', '\\0', 'X', '\\0'};
    bytes[1] = ${short ? "'\\0'" : "'B'"};
    printf("capacity %zu length %zu\\n", sizeof bytes, strlen(bytes));
    printf("bytes");
    for (size_t i = 0; i < sizeof bytes; ++i) {
        printf(" %u", (unsigned char)bytes[i]);
    }
    printf("\\ntext %s\\n", bytes);
    return 0;
}
`})),
  },
};

export function programExercise(id?: string): Exercise | undefined {
  return id && Object.hasOwn(exercises, id) ? exercises[id as ProgramId] : undefined;
}

const foundations = new Map(programFoundations.map(item => [item.id, {
  language: item.language, variants: item.choices.map((label, index) => ({ label, source: item.source(index > 0) })),
}]));

const inquiries = new Map(programFoundations.filter(item => item.inquiryInputs).map(item => [item.id, {
  language: item.language, variants: item.choices.map((label, index) => ({
    label, source: item.source(index > 0, true), stdin: item.inquiryInputs![index],
  })),
}]));

export function tracedExercise(id?: string, inquiry = false): Exercise | undefined {
  return (id && ((inquiry && inquiries.get(id)) || foundations.get(id))) || programExercise(id);
}

export function programLevel(id: string) {
  const foundational = ["code-lexical-scope", "c-string-terminator", "python-rebind-mutate", "python-nested-copy"];
  return programFoundation(id)?.level ?? (foundational.includes(id) ? "基础" : "进阶");
}
