// Curated navigation metadata. Chinese titles describe the source in the index.
// An external URL opens the publisher's material; localId refers to an existing
// platform resource. Suggested routes below are editorial paths, not syllabuses.
const cs3 = "https://opendsa-server.cs.vt.edu/ODSA/Books/CS3/html/";
const programs = "https://composingprograms.com/3ed/";
const ostep = "https://pages.cs.wisc.edu/~remzi/OSTEP/";
const network = "https://github.com/SystemsApproach/book";
const cs50 = "https://cs50.harvard.edu/sql/";
const hack = "https://www.nand2tetris.org/";
const cs188 = "https://inst.eecs.berkeley.edu/~cs188/textbook/";

export const subjects = [
  { id: "structures", title: "数据结构" },
  { id: "algorithms", title: "算法" },
  { id: "programming", title: "程序设计" },
  { id: "os", title: "操作系统" },
  { id: "networks", title: "计算机网络" },
  { id: "databases", title: "数据库" },
  { id: "architecture", title: "计算机组成原理" },
  { id: "ai", title: "人工智能" },
];

export const courses = [
  {
    id: "cs3", title: "CS3 数据结构与算法", originalTitle: "CS3 Data Structures & Algorithms",
    subjects: ["structures", "algorithms"], source: "OpenDSA", url: cs3 + "index.html", localId: "cs3-course",
    chapters: [
      {
        id: "sorting", title: "第 8 章 · 排序", originalTitle: "Sorting", url: cs3 + "InSort.html",
        points: [
          { id: "merge-concepts", title: "归并排序的两半", originalTitle: "Mergesort Concepts", url: cs3 + "Mergesort.html", localId: "merge-concepts", labId: "merge" },
          { id: "merge-implementation", title: "合并时怎样移动记录", originalTitle: "Implementing Mergesort", url: cs3 + "MergesortImpl.html", localId: "merge-implementation", labId: "merge" },
        ],
      },
      {
        id: "trees", title: "第 7 章 · 二叉树", originalTitle: "Binary Trees", url: cs3 + "BinaryTreeIntro.html",
        points: [
          { id: "binary-tree", title: "二叉树的结构", originalTitle: "Binary Trees", url: cs3 + "BinaryTree.html" },
          { id: "bst", title: "二叉搜索树", originalTitle: "Binary Search Trees", url: cs3 + "BST.html" },
        ],
      },
    ],
  },
  {
    id: "composing", title: "程序构造", originalTitle: "Composing Programs",
    subjects: ["programming"], source: "Composing Programs · 第三版", url: programs,
    chapters: [
      {
        id: "functions", title: "第 1 章 · 函数", originalTitle: "Functions", url: programs,
        points: [
          { id: "define-function", title: "定义函数", originalTitle: "Defining New Functions", url: programs + "defining-new-functions/" },
          { id: "recursion", title: "递归函数", originalTitle: "Recursive Functions", url: programs + "recursive-functions/" },
        ],
      },
    ],
  },
  {
    id: "ostep", title: "操作系统导论", originalTitle: "Operating Systems: Three Easy Pieces",
    subjects: ["os"], source: "Wisconsin–Madison · OSTEP", url: ostep,
    chapters: [
      {
        id: "scheduling", title: "第 7 章 · 调度入门", originalTitle: "Scheduling: Introduction", url: ostep + "cpu-sched.pdf",
        points: [
          { id: "sjf", title: "最短作业优先", originalTitle: "Shortest Job First", url: ostep + "cpu-sched.pdf#page=4" },
          { id: "rr", title: "时间片轮转", originalTitle: "Round Robin", url: ostep + "cpu-sched.pdf#page=7" },
        ],
      },
    ],
  },
  {
    id: "systems-approach", title: "计算机网络：系统方法", originalTitle: "Computer Networks: A Systems Approach",
    subjects: ["networks"], source: "Systems Approach", url: network,
    chapters: [
      {
        id: "internetworking", title: "第 3 章 · 网络互连", originalTitle: "Internetworking", url: network + "/tree/master/internetworking",
        points: [
          { id: "switching", title: "交换基础", originalTitle: "Switching Basics", url: network + "/blob/master/internetworking/switching.rst" },
          { id: "ip", title: "网际协议", originalTitle: "Internet (IP)", url: network + "/blob/master/internetworking/basic-ip.rst" },
        ],
      },
    ],
  },
  {
    id: "cs50-sql", title: "CS50 数据库入门", originalTitle: "CS50’s Introduction to Databases with SQL",
    subjects: ["databases"], source: "Harvard · CS50", url: cs50,
    chapters: [
      {
        id: "relating", title: "第 1 周 · 表间关系", originalTitle: "Relating", url: cs50 + "weeks/1/",
        points: [
          { id: "primary-key", title: "主键标识记录", originalTitle: "Primary Keys", url: cs50 + "notes/1/#primary-keys" },
          { id: "join", title: "连接两张表", originalTitle: "JOIN", url: cs50 + "notes/1/#join", labId: "join", relatedIds: ["outer-join", "sqljs-api"] },
        ],
      },
    ],
  },
  {
    id: "nand2tetris", title: "从与非门到计算机", originalTitle: "From Nand to Tetris",
    subjects: ["architecture"], source: "Nand to Tetris", url: hack + "course",
    chapters: [
      {
        id: "computer", title: "项目 5 · 计算机体系结构", originalTitle: "Computer Architecture", url: hack + "project05",
        points: [
          { id: "memory", title: "内存地址空间", originalTitle: "Memory.hdl", url: hack + "project05" },
          { id: "cpu", title: "Hack 中央处理器", originalTitle: "CPU.hdl", url: hack + "project05" },
        ],
      },
    ],
  },
  {
    id: "cs188", title: "CS 188 人工智能导论", originalTitle: "Introduction to Artificial Intelligence",
    subjects: ["ai", "algorithms"], source: "UC Berkeley · CS 188", url: cs188,
    chapters: [
      {
        id: "search", title: "第 1 章 · 搜索", originalTitle: "Search", url: cs188 + "search/",
        points: [
          { id: "state", title: "状态空间", originalTitle: "State Spaces and Search Problems", url: cs188 + "search/state.html" },
          { id: "heuristic", title: "启发式搜索", originalTitle: "Informed Search", url: cs188 + "search/informed.html" },
        ],
      },
    ],
  },
];

export const routes = [
  {
    id: "trace-merge", title: "从递归读到归并", steps: [
      { courseId: "composing", chapterId: "functions", pointId: "recursion" },
      { courseId: "cs3", chapterId: "sorting", pointId: "merge-concepts" },
      { courseId: "cs3", chapterId: "sorting", pointId: "merge-implementation" },
    ],
  },
  {
    id: "relate-records", title: "从主键读到连接", steps: [
      { courseId: "cs50-sql", chapterId: "relating", pointId: "primary-key" },
      { courseId: "cs50-sql", chapterId: "relating", pointId: "join" },
    ],
  },
];
