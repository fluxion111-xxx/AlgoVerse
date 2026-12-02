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
