export type StudioDraft = { experimentId: string; source: string };

// These editors share a static input validator with their respective runtime.
export const draftInstructions: Readonly<Record<string, string>> = {
  database: "沿用 starter 的 SELECT 和语句形状，只改数字门槛、排序方向、LEFT/INNER JOIN、NULL 判断或 COUNT(discount)。索引实验可在查询前添加 CREATE INDEX idx_bucket ON orders (bucket);。不要引入新表、别名或字段。",
  circuits: "返回连线表 JSON 字符串。沿用 starter 的节点和端口格式。节点为 Input、Output、And、Or、Xor 或 Not。支持有向无环组合逻辑。保持输出可连接，给节点合理坐标。",
  programming: "返回受限 ES5 代码。用 var、局部函数、数值、布尔值、分支和有限循环。把答案放进 var result。不要访问对象、网络、模块或浏览器。",
  learning: "返回 JSON 字符串。键只含 samples（数值点对）、trainCount（前段训练数）和 predictAt。保留测试样本及不同训练横坐标。更改一个变量。",
  compiler: "返回用于观察分词与运算树的 JavaScript 源码。如 let total = (2 + 3) * 4。只使用简单声明、算术、条件和标识符。编辑器只解析语法。",
};

export function canProposeSource(space: string) {
  return Object.hasOwn(draftInstructions, space);
}


export function canDraftStudioTask(task: {id:string;space:string}) {
  return canProposeSource(task.space);
}

const taskInstructions: Readonly<Record<string, string>> = {
  "digital-full-adder": "返回完整连线表 JSON 字符串。保留输入 a、b、cin 和输出 sum、carry，参考 starter 中的端口和坐标。只用 Input、Output、And、Or、Not、Xor，接满每个输入端口并避免有向环。",
  "train-xor-activation": '返回 JSON 字符串，只用 activation（"linear" 或 "tanh"）、width（2–8 的整数）、epochs（1–240 的整数）、rate（0.005–0.25）。比较学习率时只改 rate，保持其他参数。',
  "syntax-cyk-membership": '返回 JSON 字符串，只用 grammar 和 input。每行一个大写变量的产生式，如 S -> AB | a。首条左侧为开始变量；仅开始变量可生成 λ。输入串最多 24 字。',
};

export function studioDraftInstructions(task: { id: string; space: string }) {
  return taskInstructions[task.id] ?? draftInstructions[task.space];
}
