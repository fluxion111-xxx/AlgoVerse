type Text = readonly [zh: string, en: string];

type InquiryTheme = {
  id: string;
  title: Text;
  prompt: Text;
  topic: string;
  path?: string;
  program?: string;
};

const themes: Record<string, readonly InquiryTheme[]> = {
  programming: [
    { id: "recursion", title: ["递归如何返回", "How recursive calls return"], topic: "runtime-factorial-return-stack-trace", program: "python-factorial-return",
      prompt: ["改变递归深度。逐帧找出返回值。", "Change the recursion depth and follow each return value up the stack."] },
    { id: "pointers", title: ["指针指向哪一格", "Following an array pointer"], topic: "c-array-decay-length", program: "c-array-pointer",
      prompt: ["改变指针偏移。对照地址和数组值。", "Move the pointer and compare the address and the value in the target cell."] },
    { id: "copies", title: ["副本与引用", "Copies and references"], topic: "cpp-copy-move", program: "cpp-copy-constructor",
      prompt: ["改用引用。找出同步变化的对象。", "Replace a copy with a reference and find which objects change together."] },
    { id: "cleanup-hypothesis", title: ["清理何时发生", "When cleanup happens"], topic: "recursion-stack", program: "cap-generator-close",
      prompt: ["猜关闭时能否产出。改源码验证。", "Predict whether a close handler may yield. Rewrite the handler and compare the resulting traces."] },
  ],
  learning: [
    { id: "boundary", title: ["特征与分类边界", "Features and decision boundaries"], topic: "nonlinear-activation",
      path: "training-lab/index.html#problem=classification&dataset=xor&networkShape=4,2&activation=tanh&seed=0.2817",
      prompt: ["切换乘积特征。对照边界与损失。", "Toggle the product feature and compare the decision boundary and loss."] },
    { id: "generalization", title: ["容量与泛化", "Capacity and generalization"], topic: "train-test-split",
      path: "training-lab/index.html#problem=classification&dataset=spiral&networkShape=6,4&percTrainData=30&showTestData=true&seed=0.391",
      prompt: ["加深网络。对照训练和测试损失。", "Add a hidden layer and compare training loss with test loss on the spiral."] },
    { id: "regression", title: ["拟合连续曲面", "Fitting a continuous surface"], topic: "linear-regression-residual-mse",
      path: "training-lab/index.html#problem=regression&regDataset=reg-gauss&networkShape=4,2&learningRate=0.03&seed=0.427",
      prompt: ["改变学习率。看曲面如何贴近样本。", "Vary the learning rate and inspect how the fitted surface approaches the samples."] },
    { id: "sampling-hypothesis", title: ["格点间能拟合吗", "Can the model interpolate between samples?"], topic: "train-test-split",
      path: "training-lab/index.html?surface=cap-period-alias#problem=regression&regDataset=course-surface&activation=tanh&networkShape=4,2&seed=0.5581&x=true&y=true&showTestData=true",
      prompt: ["预测格点间的曲面。自定特征和训练轮数。", "Predict the gaps between the observed lines. Choose the features and epoch budget, then compare equally trained runs."] },
  ],
  events: [
    { id: "election", title: ["主节点换届", "Leader elections"], topic: "raft-election-term", path: "events/index.html",
      prompt: ["右击主节点并停机。观察下一任是谁。", "Stop the leader from its context menu and watch the next election."] },
    { id: "commit", title: ["日志何时提交", "When a log entry commits"], topic: "raft-current-term-commit", path: "events/index.html?cluster=3",
      prompt: ["写入日志。对照副本与提交位置。", "Send a log value and compare replicated entries with each node’s commit index."] },
    { id: "delay", title: ["延迟与重试", "Delayed messages and retries"], topic: "majority-quorum-intersection", path: "events/index.html?cluster=7&latency=slow",
      prompt: ["调整消息延迟。右击丢包再观察重试。", "Change message latency, drop a message from its context menu and watch for retries."] },
    { id: "replica-hypothesis", title: ["哪一步改写日志", "What rewrites a log suffix?"], topic: "raft-current-term-commit", path: "events/index.html?activity=course-cap-conflicting-rewrite",
      prompt: ["预测谁会改写日志。自行决定停机和恢复。", "Predict which logs will change. Choose replicas to stop and restart, then compare runs at the same virtual time."] },
  ],
  compiler: [
    { id: "syntax", title: ["表达式怎样成树", "From expressions to syntax trees"], topic: "context-free-grammar", path: "parser-lab/demo/index.html",
      prompt: ["改写表达式。对照词元和语法树。", "Edit an expression and compare its tokens with its syntax tree."] },
    { id: "flow", title: ["循环的出口", "Loop exit paths"], topic: "cfg-basic-block-leaders", path: "parser-lab/demo/index.html?lesson=loop-flow",
      prompt: ["交换跳过和退出。沿控制流找出口。", "Swap continue and break and follow the resulting control-flow edges."] },
    { id: "calls", title: ["函数调用点", "Static call sites"], topic: "recursion-stack", path: "parser-lab/demo/index.html?lesson=calls",
      prompt: ["添加一次函数调用。看调用点如何变化。", "Add a function call and inspect the static call sites in each scope."] },
    { id: "initializer-hypothesis", title: ["改写循环初始化", "Investigating initializer nodes"], topic: "context-free-grammar", path: "parser-lab/demo/index.html?lesson=cap-for-init",
      prompt: ["猜哪些改写会改变节点。动手验证。", "Propose two equivalent loop initializers, predict which node changes, and inspect the resulting syntax trees."] },
  ],
  structures: [
    { id: "tree", title: ["树的查找路径", "Search paths in trees"], topic: "bst-ordering", path: "structures/index.html?algorithm=Tree.BST",
      prompt: ["换序插入相同的键。比较查找路径。", "Insert the same keys in different orders and compare the search paths."] },
    { id: "heap", title: ["堆顶如何修复", "Repairing a heap"], topic: "binary-heap", path: "structures/index.html?algorithm=Heap.Binary",
      prompt: ["插入一组数。删除堆顶并跟踪交换。", "Insert your values, remove the minimum and follow the swaps that repair the heap."] },
    { id: "sort", title: ["同一数组怎样排序", "Sorting the same array"], topic: "comparison-sort-decision-tree", path: "structures/index.html?algorithm=Sort.Comparison",
      prompt: ["输入含重复值的数组。换种排序再比一次。", "Enter repeated values, sort them, then reload the same input and compare a second algorithm."] },
    { id: "reachability-hypothesis", title: ["交换起点与可达范围", "Testing reachability from another source"], topic: "bfs-unweighted-distance", path: "structures/index.html?algorithm=Graph.DFS&lesson=struct-cap-dfs-reverse",
      prompt: ["任选起点。先画可达集，再运行。", "Pick your own source, sketch its reachable set for each direction, and compare the animated searches."] },
  ],
  systems: [
    { id: "preemption", title: ["短进程何时抢占", "When a short job preempts"], topic: "cpu-turnaround-response", path: "systems/index.html?lesson=preemption",
      prompt: ["推迟短进程到达。看甘特图在哪切换。", "Delay the short job’s arrival and locate the preemption in the Gantt chart."] },
    { id: "quantum", title: ["时间片与响应", "Time slices and response"], topic: "round-robin-preemption-overhead", path: "systems/index.html?lesson=quantum",
      prompt: ["改变时间片。对照首次响应和周转时间。", "Change the quantum and compare response and turnaround times."] },
    { id: "priority", title: ["低优先级等多久", "Waiting at low priority"], topic: "cpu-turnaround-response", path: "systems/index.html?lesson=priority-starvation",
      prompt: ["加入高优先级进程。比较各进程等待时间。", "Add a high-priority arrival and compare how long each process waits."] },
    { id: "slot-hypothesis", title: ["预测调度的空槽", "Predicting empty scheduling slots"], topic: "cpu-turnaround-response", path: "systems/index.html?lesson=cap-barrier",
      prompt: ["设计到达时刻。预测空槽，再对照。", "Design a workload, predict idle slots, then compare the reserved policy with a policy that can borrow service."] },
  ],
};

export const inquiryThemes = (room: string): readonly InquiryTheme[] => Object.hasOwn(themes, room) ? themes[room] : [];
export const practiceName = (room: string, en: boolean) => inquiryThemes(room).length
  ? (en ? "Independent inquiry" : "自主探究") : (en ? "Free workbench" : "自由工作台");
export const inquiryHref = (room: string, id: string) =>
  `/experiments/room/${room}?mode=explore&inquiry=${encodeURIComponent(id)}`;
