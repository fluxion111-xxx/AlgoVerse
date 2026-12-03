import { nativeCaseLibrary } from "@/lib/experiments/nativeCaseLibrary";

export const environments: Record<
  string,
  { name: string; path?: string; topic?: string; defaultTask?: string }
> = {
  programming: {
    name: "Python Tutor · 执行可视化",
    path: "execution-lab/index.html",
    defaultTask: "code-recursive-stack",
    topic: "loop-invariants",
  },
  circuits: {
    name: "CircuitVerse",
    path: "circuits/index.html?activity=digital-mux",
    topic: "multiplexer-select-line",
  },
  database: { name: "PostgreSQL · PGlite", topic: "query-plans" },
  learning: {
    name: "TensorFlow Playground",
    path: "training-lab/index.html",
    topic: "nonlinear-activation",
    defaultTask: "train-xor-activation",
  },
  graphics: {
    name: "WebGL2 Fundamentals · 3D Camera",
    path: "camera-lab/index.html",
    topic: "orthographic-versus-perspective",
  },
  git: {
    name: "Learn Git Branching",
    path: "git/index.html?NODEMO&locale=zh_CN",
    topic: "git-fast-forward-history",
    defaultTask: "git-fast-forward",
  },
  events: {
    name: "RaftScope",
    path: "events/index.html",
    topic: "raft-election-term",
    defaultTask: "message-lamport",
  },
  compiler: {
    name: "Esprima · Online Parsing",
    path: "parser-lab/demo/index.html",
    defaultTask: "syntax-operator-tree",
    topic: "context-free-grammar",
  },
  structures: {
    name: "Data Structure Visualizations",
    path: "structures/index.html?algorithm=Tree.BST",
    topic: "bst-ordering",
    defaultTask: "tree-traversal",
  },
  systems: {
    name: "CPU Scheduler",
    path: "systems/index.html",
    topic: "cpu-turnaround-response",
  },
  networks: {
    name: "NetSim",
    path: "networks/index.html?activity=gs-first-ping",
    defaultTask: "network-transmission",
    topic: "cidr-prefix-match",
  },
};

export type NativeLesson = { path?: string; sql?: string; title?: string; view?: "program" | "clocks" | "cyk" | "paging" | "pathfinding" | "git-index" | "regression" | "model" | "resources" | "system-graph" | "model-inspect"; steps?: readonly string[] };

// Each entry needs a matching activity in the destination, even when that
// destination is already installed as a room's free-practice environment.
export const nativeLessons: Record<string, NativeLesson> = {
  ...Object.fromEntries(nativeCaseLibrary.map(({ id, path, sql, view, steps, runtime }) => [id, { path, sql, view, steps, title: runtime }])),
  "code-loop-invariant": { path: "execution-lab/index.html?lesson=loop" },
  "code-recursive-stack": { path: "execution-lab/index.html?lesson=recursion" },
  "code-lexical-scope": { path: "execution-lab/index.html?lesson=closure" },
  "memory-visualization": { path: "execution-lab/index.html?lesson=memory" },
  "digital-full-adder": { path: "circuits/index.html?activity=digital-full-adder" },
  "digital-mux": { path: "circuits/index.html?activity=digital-mux" },
  "digital-demorgan": { path: "circuits/index.html?activity=digital-demorgan" },
  "postgres-query-plan": { sql: "EXPLAIN ANALYZE SELECT id FROM orders WHERE bucket BETWEEN 1 AND 3;" },
  "sql-group-workshop": { sql: "SELECT status, COUNT(*) AS n, SUM(amount) AS total FROM orders WHERE amount >= 50 GROUP BY status HAVING COUNT(*) > 1 ORDER BY total DESC;" },
  "sql-join-workshop": { sql: "SELECT c.id, COUNT(o.id) AS n FROM customers c LEFT JOIN orders o ON c.id = o.customer_id GROUP BY c.id ORDER BY n, c.id LIMIT 12;" },
  "sql-null-workshop": { sql: "SELECT COUNT(*) AS n FROM orders WHERE discount = NULL;" },
  "transaction-concurrency": { sql: "SELECT * FROM accounts ORDER BY id;", steps: ["查看三个账户的余额。", "在同一会话中开始事务、修改余额并回滚。", "重新查询，确认原余额恢复。"] },
  "b-plus-tree": { sql: "EXPLAIN ANALYZE SELECT * FROM orders WHERE id BETWEEN 101 AND 104;", steps: ["查看 orders 的主键索引。", "运行范围查询，对照执行计划。", "打开 B+ 树可视化，观察索引定位过程。"] },
  "train-xor-activation": { path: "training-lab/index.html" },
  "train-fit-residual": { view: "regression", title: "ml.js · Linear regression" },
  "train-influential-point": { view: "regression", title: "ml.js · Linear regression" },
  "knn-classification": { view: "model", title: "K-nearest neighbors", steps: ["移动待分类点。", "调整 K，再看连线和投票。", "切换距离度量。"] },
  "k-means": { view: "model", title: "Lloyd K-Means", steps: ["观察起始簇中心。", "逐轮查看分簇与中心移动。", "移动一个起始中心，再重算。"] },
  "gradient-descent": { view: "model", title: "Gradient descent", steps: ["逐步观察损失。", "保留这一轮作基线。", "调大学习率，检查是否收敛。"] },
  "train-holdout": {
    path: "training-lab/index.html#problem=classification&dataset=xor&percTrainData=50&seed=0.31415",
    steps: ["固定数据集和学习率。", "训练并读两条损失线。", "调整训练样本比例。", "重置后训练相同轮数。"],
  },
  "camera-projection": { path: "camera-lab/index.html?lesson=projection" },
  "camera-clip": { path: "camera-lab/index.html?lesson=clip" },
  "git-fast-forward": { path: "git/index.html?NODEMO&locale=zh_CN", steps: ["新建 topic 分支。", "在 topic 上提交。", "回到主分支并合并。", "观察父提交和分支指针。"] },
  "git-index-worktree": { view: "git-index", title: "isomorphic-git · Local repository" },
  "message-lamport": { view: "clocks", title: "Lamport clocks", steps: ["逐步播放 A 的发送事件。", "先让 B 发生本地事件，再投递消息。", "对比投递前后的逻辑时钟。"] },
  "message-concurrency": { view: "clocks", title: "Vector clocks", steps: ["让 A 和 B 分别执行本地事件。", "选择这两个事件，检查向量。", "让 A 再向 B 发信，对比收到消息后的事件。"] },
  "syntax-cyk-membership": { view: "cyk", title: "OpenDSA · OpenFLAP CYK" },
  "syntax-token-spans": { path: "parser-lab/demo/index.html?lesson=tokens" },
  "syntax-operator-tree": { path: "parser-lab/demo/index.html?lesson=tree" },
  "pathfinding": { view: "pathfinding", title: "Dijkstra / A*", steps: ["在同一张地图运行两种算法。", "逐步比较访问的格子。", "加一道障碍，再比较路径和成本。"] },
  "sorting": { path: "structures/index.html?algorithm=Sort.Comparison" },
  "hash-collisions": { path: "structures/index.html?algorithm=Hash.SeparateChaining" },
  "tree-traversal": { path: "structures/index.html?algorithm=Tree.BST&lesson=traversal", steps: ["观察初始的四个节点。", "切换前序、中序、后序。", "打印遍历结果，再插入一个值重试。"] },
  "graph-traversal": { path: "structures/index.html?algorithm=Graph.BFS" },
  "cpu-scheduling": { path: "systems/index.html" },
  "page-replacement": { view: "paging", title: "FIFO / LRU / OPT", steps: ["让三种策略读同一串页号。", "逐步查看页框和淘汰位置。", "增加一个页框，再比较缺页次数。"] },
  "memory-allocation": { view: "resources", title: "Contiguous heap allocation", steps: ["逐步查看分配和释放。", "比较两种策略的最大连续空块。", "试着追加新请求。"] },
  "deadlock-avoidance": { view: "resources", title: "Banker’s algorithm", steps: ["检查试分配后的资源总量。", "查看进程完成的顺序。", "改变请求，再观察结果。"] },
  "network-transmission": { path: "networks/index.html?activity=gs-first-ping", steps: ["从设备区添加一台电脑。", "用网线连接电脑和交换机。", "设置同网段的 IPv4 地址。", "发送 ICMP 请求并观察往返时延。"] },
  "tcp-congestion": { path: "networks/index.html?activity=tcp-congestion" },
  "dynamic-routing": { path: "networks/index.html?activity=ospf-reroute" },
};
