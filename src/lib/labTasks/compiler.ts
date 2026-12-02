import type { StudioTask } from "./types";

export const compilerTasks: StudioTask[] = [
  {
    id: "syntax-token-spans",
    space: "compiler",
    runtime: "Acorn",
    title: "从源码定位词法记号",
    description: "编辑源码，点击记号选中原文。",
    topicIds: ["lexer-token-spans-original-text", "lexer-keyword-whole-identifier", "tokens-and-syntax"],
    goal: "按源码位置区分记号。",
    starter: "const ifx = 12;\nif (ifx >= 10) {\n  let doubled = ifx * 2;\n}",
    steps: ["选中 if 与 ifx，核对字符范围。", "把 >= 换成 >，检查记号和偏移。"],
    challenge: "在第一行增加空格。哪些偏移跟着改变？",
  },
  {
    id: "syntax-operator-tree",
    space: "compiler",
    runtime: "Acorn",
    title: "括号怎样改变语法树",
    description: "比较两种表达式的 AST。",
    topicIds: [
      "grammar-associativity-tree",
      "compiler-ast-build-binary-tree",
      "parser-tiers-consume-precedence",
    ],
    goal: "从父子节点找出运算的分组方式。",
    starter: "const total = 2 + 3 * 4 - 5;",
    steps: ["打开树，找到乘法的父节点。", "给加法加上括号，再运行。", "点击新的根运算符，核对原文。"],
    challenge: "连减两次。改变第二次分组。",
  },
];
