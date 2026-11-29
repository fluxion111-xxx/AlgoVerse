import { sqlForConfig } from "./engine.js";
const presentations = {
  "sql-join": {
    variantKey: "placement",
    variants: ["on", "where"],
    caption: { on: "条件放在 ON", where: "条件放在 WHERE" },
    inputName: "最低分数",
    inputType: "number",
    inputHint: "范围 0 至 100",
    variantName: "筛选条件位置",
    codeLabel: "SQL · SQLite",
    metricLabel: "输出行数",
    predictionSubject: "ON 行数",
    baseline: "on",
    sample: "林一 88 分，周宁 45 分。<br>何晴没有成绩记录。",
    guide: "固定分数门槛。<br>分别试试 ON 和 WHERE。",
    inputValue: (c) => String(c.threshold),
    summary: (c) => `阈值 ${c.threshold}`,
    metric: (r) => r.metrics.rowCount,
    sameInput: (a, b) => a.threshold === b.threshold,
    explain: (a, b) => `ON 留下 ${a} 行。WHERE 留下 ${b} 行。`,
    parse(raw, variant) {
      if (!/^\d{1,3}$/.test(raw) || Number(raw) > 100)
        throw Error("请输入 0 至 100 的整数");
      return { placement: variant, threshold: Number(raw) };
    },
    preview: (c) => sqlForConfig(c) + "\n\n:minScore = " + c.threshold,
    extend: (c) => ({ ...c, threshold: c.threshold === 100 ? 0 : 100 }),
  },
  "stable-merge": {
    variantKey: "tie",
    variants: ["left", "right"],
    caption: { left: "同键先取左", right: "同键先取右" },
    inputName: "排序键序列",
    inputType: "text",
    inputHint: "输入 2 至 20 个整数",
    variantName: "相等时的取法",
    codeLabel: "归并输入",
    metricLabel: "同键逆序对",
    predictionSubject: "右优先逆序",
    baseline: "right",
    sample: "排序键可重复。<br>原序号用于追踪同键。",
    guide: "保持输入次序。<br>只换同键的取法。",
    inputValue: (c) => c.values.join(", "),
    summary: (c) => c.values.join(" "),
    metric: (r) => r.metrics.inversions,
    sameInput: (a, b) => JSON.stringify(a.values) === JSON.stringify(b.values),
    explain: (a, b) => `右优先逆序 ${a} 对。左优先逆序 ${b} 对。`,
    parse(raw, variant) {
      const parts = raw.split(/[\s,，]+/);
      if (
        parts.length < 2 ||
        parts.length > 20 ||
        parts.some((p) => !/^[-+]?\d{1,2}$/.test(p))
      )
        throw Error("请输入 2 至 20 个整数");
      return { tie: variant, values: parts.map(Number) };
    },
    preview: (c) => c.values.map((v, i) => `${v} [${i + 1}]`).join("   "),
    extend: (c) => ({
      ...c,
      values:
        c.values.length < 20
          ? [...c.values, c.values[0]]
          : [...c.values].reverse(),
    }),
  },
};
export { presentations };
