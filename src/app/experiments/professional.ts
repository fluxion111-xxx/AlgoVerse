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
    path: "circuits/index.html",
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
  },
  events: {
    name: "RaftScope",
    path: "events/index.html",
    topic: "raft-election-term",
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
  },
  systems: {
    name: "CPU Scheduler",
    path: "systems/index.html",
    topic: "cpu-turnaround-response",
  },
  networks: {
    name: "NetSim",
    path: "networks/index.html",
    defaultTask: "network-transmission",
    topic: "cidr-prefix-match",
  },
};

export type NativeLesson = { path?: string; sql?: string; title?: string; steps?: readonly string[] };

// Each entry needs a matching activity in the destination, even when that
// destination is already installed as a room's free-practice environment.
export const nativeLessons: Record<string, NativeLesson> = {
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
  "train-holdout": {
    path: "training-lab/index.html#problem=classification&dataset=xor&percTrainData=50&seed=0.31415",
    steps: ["固定数据集和学习率。", "训练并读两条损失线。", "调整训练样本比例。", "重置后训练相同轮数。"],
  },
  "camera-projection": { path: "camera-lab/index.html?lesson=projection" },
  "camera-clip": { path: "camera-lab/index.html?lesson=clip" },
  "git-fast-forward": { path: "git/index.html?NODEMO&locale=zh_CN", steps: ["新建 topic 分支。", "在 topic 上提交。", "回到主分支并合并。", "观察父提交和分支指针。"] },
  "syntax-token-spans": { path: "parser-lab/demo/index.html?lesson=tokens" },
  "syntax-operator-tree": { path: "parser-lab/demo/index.html?lesson=tree" },
  "sorting": { path: "structures/index.html?algorithm=Sort.Comparison" },
  "hash-collisions": { path: "structures/index.html?algorithm=Hash.SeparateChaining" },
  "tree-traversal": { path: "structures/index.html?algorithm=Tree.BST&lesson=traversal", steps: ["插入 4、2、6、1。", "切换前序、中序、后序。", "单击 Print，对比顺序。"] },
  "graph-traversal": { path: "structures/index.html?algorithm=Graph.BFS" },
  "cpu-scheduling": { path: "systems/index.html" },
  "network-transmission": { path: "networks/index.html?activity=gs-first-ping", steps: ["从设备区添加一台电脑。", "用网线连接电脑和交换机。", "设置同网段的 IPv4 地址。", "发送 ICMP 请求并观察往返时延。"] },
  "tcp-congestion": { path: "networks/index.html?activity=tcp-congestion" },
  "dynamic-routing": { path: "networks/index.html?activity=ospf-reroute" },
};
