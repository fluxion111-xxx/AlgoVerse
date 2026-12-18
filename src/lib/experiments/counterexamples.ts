export type CounterexampleTemplate = {
  id: string;
  space: string;
  task?: string;
  title: string;
  keywords: string[];
  misconception: string;
  counterexampleSetup: string;
  expectedObservation: string;
  nextStepHint: string;
  tutorQuestion: string;
};

export const counterexampleTemplates: readonly CounterexampleTemplate[] = [
  {
    id: "belady-fifo-paging",
    space: "systems",
    title: "页置换 Belady 异常反例（FIFO vs LRU）",
    keywords: ["页置换", "fifo", "lru", "缺页", "belady", "虚拟内存", "分页", "page"],
    misconception: "直觉认为“增加物理页框数一定能减少缺页次数”。",
    counterexampleSetup: "在页置换工作台输入经典序列 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5，分别对比页框数 = 3 与 页框数 = 4 下的 FIFO 缺页数。",
    expectedObservation: "页框从 3 增至 4 时，FIFO 缺页次数反而从 9 次上升到 10 次（Belady 异常），而 LRU 保持单调不增。",
    nextStepHint: "切换为 LRU 再跑一次并保存快照，对比两种算法的缺页率变化。",
    tutorQuestion: "请结合当前页置换实验的实测缺页次数，解释为什么 FIFO 会出现 Belady 异常，而具备栈性质的 LRU 不会？",
  },
  {
    id: "quicksort-sorted-degradation",
    space: "structures",
    title: "快速排序有序输入退化反例（O(n²) vs 归并）",
    keywords: ["排序", "快排", "快速排序", "归并", "时间复杂度", "最坏", "sort", "quick", "merge"],
    misconception: "直觉认为“快排在所有输入下都比归并排序更快”。",
    counterexampleSetup: "构造已排序或逆序序列输入，对比快速排序（固定枢轴）与归并排序的比较次数与递归深度。",
    expectedObservation: "有序输入导致划分极度不均，快排退化为 O(n²)，比较次数远超归并排序的 O(n log n)。",
    nextStepHint: "尝试改为随机序列后重新运行并保存两份快照做双轮对比。",
    tutorQuestion: "请根据当前排序实验结果，分析为什么有序数组会让固定枢轴快排退化，以及随机枢轴如何缓解这一问题？",
  },
  {
    id: "astar-overestimate-heuristic",
    space: "structures",
    title: "A* 启发函数不可采纳反例（vs Dijkstra）",
    keywords: ["a*", "dijkstra", "最短路径", "寻路", "启发", "图搜索", "path", "bfs"],
    misconception: "直觉认为“A* 只要加了启发式就一定比 Dijkstra 更快且保证最短路径”。",
    counterexampleSetup: "在路径搜索工作台对比 Dijkstra 与高权重启发式 A* 在带障碍网格上的扩展节点数与路径长度。",
    expectedObservation: "当启发估计高估真实剩余代价时，A* 虽然扩展节点少，但可能绕过真正的最短路径。",
    nextStepHint: "调低启发权重回到可采纳区间重新运行，对比路径代价是否恢复最优。",
    tutorQuestion: "请结合当前寻路实验数据，解释启发函数的“可采纳性”条件为何决定 A* 能否保证最优解？",
  },
  {
    id: "sql-index-full-scan",
    space: "database",
    title: "数据库索引失效与全表扫描反例",
    keywords: ["sql", "索引", "查询计划", "explain", "b+", "数据库", "事务", "全表", "database", "index"],
    misconception: "直觉认为“只要字段建了索引，查询就一定会走 Index Scan 变快”。",
    counterexampleSetup: "在 SQL 终端分别运行带索引列等值查询与对索引列施加函数/高选择率范围条件查询，使用 EXPLAIN ANALYZE 对比执行计划。",
    expectedObservation: "当条件包裹函数或返回行数占比过高时，PostgreSQL 优化器会放弃索引转而选择 Seq Scan（全表扫描）。",
    nextStepHint: "改写为等价范围条件再跑一次 EXPLAIN ANALYZE，并保存快照对比执行计划。",
    tutorQuestion: "请结合当前 PostgreSQL 的 EXPLAIN ANALYZE 执行计划，解释优化器为什么在反例查询中放弃了索引扫描？",
  },
  {
    id: "cpu-sjf-starvation",
    space: "systems",
    title: "短任务优先调度饥饿与抢占反例",
    keywords: ["调度", "进程", "线程", "饥饿", "抢占", "sjf", "srtf", "cpu", "操作系统", "schedule"],
    misconception: "直觉认为“短作业优先总是兼顾吞吐量与公平性”。",
    counterexampleSetup: "在资源调度实验室提交一个长任务，随后连续插入短任务，观察长任务的等待时间与响应延迟。",
    expectedObservation: "不断到达的短任务持续抢占 CPU，长任务陷入长期等待（饥饿现象）。",
    nextStepHint: "尝试调整任务到达间隔或改用时间片轮转对比平均等待时间与最大等待时间。",
    tutorQuestion: "请依据当前调度实验的等待时间数据，解释为什么最短剩余时间优先会导致长任务饥饿以及老化机制如何改进？",
  },
  {
    id: "program-stack-trace",
    space: "programming",
    title: "程序执行调用栈与变量可变性反例",
    keywords: ["python", "c++", "指针", "递归", "栈", "闭包", "变量", "引用", "编程", "程序", "函数"],
    misconception: "直觉容易混淆“值传递 / 引用共享”或忽略递归调用栈帧的独立作用域。",
    counterexampleSetup: "在程序执行实验室单步跟踪默认参数或递归栈帧变化，观察每一步内存对象引用与局部变量帧。",
    expectedObservation: "单步追踪清晰暴露共享对象的原地修改或深层递归栈帧增长，与直觉预期不同。",
    nextStepHint: "修改源码解除共享引用后重新单步运行，保存快照对比变量轨迹。",
    tutorQuestion: "请结合当前程序单步执行的调用栈与变量快照，指出导致结果偏离预期的具体代码行与内存机制。",
  },
  {
    id: "circuit-carry-chain",
    space: "circuits",
    title: "数字电路全加器进位边界反例",
    keywords: ["电路", "逻辑门", "全加器", "半加器", "进位", "布尔", "异或", "xor", "circuit"],
    misconception: "直觉容易遗漏低位进位 Cin=1 对高位和输出 Sum 与 Cout 的组合影响。",
    counterexampleSetup: "在数字电路一位全加器中将输入拨至 A=1, B=1, Cin=1 与 A=1, B=0, Cin=1，逐项核验真值表输出。",
    expectedObservation: "当三路输入全为 1 时，Sum=1 且 Cout=1，单独半加器无法处理来自低位的进位信号。",
    nextStepHint: "修改 Cin 输入观察门电路信号传导路径，并保存快照记录实测真值表。",
    tutorQuestion: "请结合当前全加器引脚电平观测，解释两级半加器加或门为何能完整覆盖 Cin=1 的进位边界？",
  },
  {
    id: "git-merge-conflict",
    space: "git",
    title: "Git 分叉提交与三方合并冲突反例",
    keywords: ["git", "分支", "合并", "rebase", "commit", "冲突", "版本控制"],
    misconception: "直觉认为“合并两个分支总能自动快进（Fast-Forward）”。",
    counterexampleSetup: "在版本控制实验室从共同祖先分叉出两个独立提交并尝试合并，观察提交图拓扑与三方合并结果。",
    expectedObservation: "当目标分支已有新提交时无法 Fast-Forward，必须生成新的双亲合并提交（或处理冲突）。",
    nextStepHint: "对比 merge 与 rebase 在提交历史图上的拓扑差异并保存快照。",
    tutorQuestion: "请结合当前 Git 提交图，说明何时能触发快进合并、何时必须进行三方合并？",
  },
  {
    id: "network-tcp-congestion",
    space: "networks",
    title: "网络传输拥塞与丢包重传反例",
    keywords: ["网络", "tcp", "udp", "拥塞", "路由", "icmp", "ip", "丢包", "ospf", "network"],
    misconception: "直觉认为“发送速率越高，网络有效吞吐量就越高”。",
    counterexampleSetup: "在网络传输实验室收窄瓶颈链路带宽或制造链路中断，观察数据包排队、丢包与重传行为。",
    expectedObservation: "超过瓶颈链路容量后队列溢出引发连续丢包与重传，有效吞吐反而骤降。",
    nextStepHint: "调整链路参数重新回放数据包，保存快照对比延迟与送达率。",
    tutorQuestion: "请结合当前网络仿真结果，解释拥塞控制为何要在丢包时主动缩减发送窗口？",
  },
  {
    id: "distributed-vector-clock",
    space: "events",
    title: "分布式逻辑时钟并发事件反例",
    keywords: ["时钟", "并发", "因果", "raft", "分布式", "共识", "lamport", "vector"],
    misconception: "直觉认为“Lamport 时间戳更大的事件一定发生在更晚的因果位置”。",
    counterexampleSetup: "在消息与时钟实验室分别触发节点 A 与节点 B 的本地事件并延迟投递消息，比较 Lamport 时钟与向量时钟。",
    expectedObservation: "两个无因果关系的并发事件也可能产生 C(a) < C(b)，只有向量时钟才能准确判定并发关系。",
    nextStepHint: "手动改变消息投递顺序并保存快照，对比因果偏序的变化。",
    tutorQuestion: "请结合当前消息投递序列，解释为什么 Lamport 时钟不能反推因果关系，而向量时钟可以？",
  },
];

export function matchCounterexample(input: {
  topicId?: string;
  prompt?: string;
  room?: string;
}): CounterexampleTemplate {
  const haystack = `${input.topicId ?? ""} ${input.prompt ?? ""} ${input.room ?? ""}`.toLowerCase();
  if (input.room) {
    const byRoom = counterexampleTemplates.filter((t) => t.space === input.room);
    const exactRoomKeyword = byRoom.find((t) => t.keywords.some((kw) => haystack.includes(kw)));
    if (exactRoomKeyword) return exactRoomKeyword;
    if (byRoom[0]) return byRoom[0];
  }
  let best = counterexampleTemplates[0];
  let bestScore = -1;
  for (const item of counterexampleTemplates) {
    let score = 0;
    for (const kw of item.keywords) {
      if (haystack.includes(kw)) score += kw.length >= 3 ? 3 : 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return bestScore > 0 ? best : counterexampleTemplates[5]; // default: program-stack-trace
}

export function getCounterexampleById(id: string | null | undefined): CounterexampleTemplate | undefined {
  if (!id) return undefined;
  return counterexampleTemplates.find((item) => item.id === id);
}

export function counterexampleHref(template: CounterexampleTemplate, options?: { topicId?: string; prompt?: string }) {
  const params = new URLSearchParams({ counterexample: template.id });
  if (options?.topicId) params.set("topic", options.topicId);
  if (options?.prompt) params.set("cePrompt", options.prompt.slice(0, 120));
  return `/experiments/room/${template.space}?${params.toString()}`;
}
