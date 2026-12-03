type Action = ["local", number] | ["send", number, number] | ["deliver", number];
type Stamp = { time: number; vector: number[] };
const nodeName = (n: number) => String.fromCharCode(65 + n);
export function clockRelation(a: number[], b: number[]) {
  const smaller = a.some((x, i) => x < b[i]),
    larger = a.some((x, i) => x > b[i]);
  return smaller && larger ? "并发" : smaller ? "先发生" : larger ? "后发生" : "同一时间戳";
}
export function simulateEvents(actions: Action[], nodeCount = 3) {
  if (!Array.isArray(actions) || actions.length > 60) throw Error("最多操作 60 次。");
  if (!Number.isInteger(nodeCount) || nodeCount < 2 || nodeCount > 6) throw Error("请选择 2 至 6 个节点。");
  const clocks: Stamp[] = Array.from({ length: nodeCount }, () => ({ time: 0, vector: Array<number>(nodeCount).fill(0) }));
  const pending = new Map<number, Stamp & { from: number; to: number }>();
  const trace: { node: number; label: string; time: number; vector: number[] }[] = [];
  let next = 1;
  function tick(node: number, label: string, msg?: Stamp) {
    const clock = clocks[node];
    clock.time = Math.max(clock.time, msg?.time ?? 0) + 1;
    clock.vector = clock.vector.map((x, i) => Math.max(x, msg?.vector[i] ?? 0) + (i === node ? 1 : 0));
    trace.push({ node, label, time: clock.time, vector: [...clock.vector] });
  }
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n < nodeCount;
  for (const op of actions) {
    if (!Array.isArray(op) || op.length !== (op[0] === "send" ? 3 : 2)) throw Error("无效事件。");
    if (op[0] === "deliver") {
      const m = pending.get(op[1]);
      if (!m) throw Error("消息不存在或已投递。");
      tick(m.to, "收信 #" + op[1] + " ← " + nodeName(m.from), m);
      pending.delete(op[1]);
    } else if (op[0] === "local" && valid(op[1])) tick(op[1], "本地事件");
    else if (op[0] === "send" && valid(op[1]) && valid(op[2]) && op[1] !== op[2]) {
      const [, from, to] = op;
      tick(from, "发信 #" + next + " → " + nodeName(to));
      pending.set(next++, { from, to, time: clocks[from].time, vector: [...clocks[from].vector] });
    } else throw Error("请选择不同的收发节点。");
  }
  return { clocks, pending: [...pending].map(([id, m]) => ({ id, ...m })), trace };
}
export type EventAction = Action;
export function eventTrial(source: string, model = simulateEvents(JSON.parse(source))) {
  const { trace, pending, clocks } = model;
  return {
    runtimeVersion: "分布式逻辑时钟 1",
    parameters: { source },
    metrics: {
      事件数: trace.length,
      待投递: pending.length,
      最大逻辑时钟: Math.max(...clocks.map((c) => c.time)),
    },
    columns: ["进程", "事件", "逻辑时钟", "向量时钟"],
    steps: trace.map((e) => [nodeName(e.node), e.label, String(e.time), e.vector.join(",")]),
  };
}
