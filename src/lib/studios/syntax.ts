import { parse, tokenizer } from "acorn";
export function parseSyntax(source: string) {
  if (!source.trim() || source.length > 2048) throw Error("请输入 1 至 2048 字。");
  const options = { ecmaVersion: 2022 as const, sourceType: "script" as const };
  const root = parse(source, options);
  const tokens = Array.from(tokenizer(source, options)).map((t) => ({
    kind: t.type.label,
    text: source.slice(t.start, t.end),
    start: t.start,
    end: t.end,
  }));
  const nodes: { kind: string; start: number; end: number; depth: number; operator: string }[] = [];
  function walk(value: unknown, depth: number) {
    if (Array.isArray(value)) {
      value.forEach((x) => walk(x, depth));
      return;
    }
    if (!value || typeof value !== "object" || !("type" in value)) return;
    const n = value as Record<string, unknown>;
    nodes.push({
      kind: String(n.type),
      start: Number(n.start),
      end: Number(n.end),
      depth,
      operator: String(n.operator ?? ""),
    });
    if (nodes.length > 400 || depth > 64) throw Error("语法树太大，请缩短源码。");
    for (const key of Object.keys(n)) walk(n[key], depth + 1);
  }
  walk(root, 0);
  return { tokens, nodes };
}
export function syntaxTrial(source: string, parsed = parseSyntax(source)) {
  return {
    runtimeVersion: "Acorn 8.15.0 · ES2022",
    parameters: { source },
    metrics: {
      词元数: parsed.tokens.length,
      节点数: parsed.nodes.length,
      树深度: Math.max(...parsed.nodes.map((n) => n.depth)),
    },
    columns: ["节点", "起点", "终点", "深度", "运算符"],
    steps: parsed.nodes.map((n) => [n.kind, String(n.start), String(n.end), String(n.depth), n.operator]),
  };
}
