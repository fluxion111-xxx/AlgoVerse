import type { StudioTask } from "./types";

export const programmingTasks: StudioTask[] = [
  {
    id: "code-loop-invariant", title: "追踪循环累加", description: "走一轮，看两个变量。",
    space: "programming", runtime: "JS-Interpreter", topicIds: ["loop-invariants", "loop-decreasing-variant"],
    goal: "核对每轮结束时的总和。",
    steps: ["设置循环上界。", "运行后逐行看值。", "改起点再算一次。"],
    starter: "var limit = 5;\nvar total = 0;\nvar i = 1;\nwhile (i <= limit) {\n  total = total + i;\n  i = i + 1;\n}\nvar result = total;",
    challenge: "从第一个偶数开始累加。",
  },
  {
    id: "code-recursive-stack", title: "展开递归调用", description: "看每层如何返回。",
    space: "programming", runtime: "JS-Interpreter", topicIds: ["recursion-stack", "runtime-factorial-return-stack-trace"],
    goal: "找出递归停止的那一层。",
    steps: ["设置阶乘输入。", "观察各层的 n。", "找出返回的顺序。"],
    starter: "function factorial(n) {\n  if (n <= 1) return 1;\n  var tail = factorial(n - 1);\n  return n * tail;\n}\nvar input = 5;\nvar result = factorial(input);",
    challenge: "改成递归求和。",
  },
  {
    id: "code-lexical-scope", title: "跟踪闭包读写", description: "内外层读到哪个值？",
    space: "programming", runtime: "JS-Interpreter", topicIds: ["js-lexical-closure", "symbol-table-scope"],
    goal: "观察内层函数修改的变量。",
    steps: ["比较两层的 x。", "追踪两次函数调用。", "核对外层的结果。"],
    starter: "var x = 10;\nfunction outer(x) {\n  function add(n) {\n    x = x + n;\n    return x;\n  }\n  add(2);\n  return add(3);\n}\nvar inside = outer(1);\nvar result = x + inside;",
    challenge: "交换全局值和实参。",
  },
];
