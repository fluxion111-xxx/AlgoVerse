import cyk from "./vendor/openflap/cyk.cjs";
import type { RuntimeTrial } from "../runtimeTrial";

export function parseCykInput(source: string) {
  if (typeof source !== "string" || source.length > 2048) throw Error("文法与输入最多 2048 字。");
  const data = JSON.parse(source) as { grammar?: unknown; input?: unknown } | null;
  if (!data || Object.keys(data).sort().join() !== "grammar,input") throw Error("请填写文法和输入串。");
  const { grammar, input } = data;
  if (
    typeof grammar !== "string" ||
    grammar.length > 1400 ||
    typeof input !== "string" ||
    input.length > 24
  )
    throw Error("文法限 1400 字，输入串限 24 字。");
  const rules: [string, string, string][] = [];
  for (const row of grammar.split(/\r?\n/)) {
    if (!row.trim()) continue;
    const match = row.match(/^\s*([A-Z])\s*(?:->|→)\s*(.*)\s*$/);
    if (!match)
      throw Error("每行写一组产生式，如 S -> AB。");
    for (const right of match[2].split("|"))
      rules.push([match[1], "→", right.trim()]);
  }
  if (cyk.validate(rules)) throw Error("请检查乔姆斯基范式 (CNF) 和开始变量。");
  return { grammar, input, rules };
}

export function parseCyk(source: string) {
  const { grammar, input, rules } = parseCykInput(source);
  const result = cyk.parse(rules, input);
  const trial: RuntimeTrial = {
    parameters: { source: JSON.stringify({ grammar, input }), grammar, input },
    metrics: {
      Accepted: result.accepted ? 1 : 0,
      "Input length": input.length,
      Productions: rules.length,
    },
    columns: ["Start index", "Span length", "Substring", "Deriving variables"],
    steps: result.table.flatMap((row, length) =>
      row.map((variables, start) => [
        String(start),
        String(length + 1),
        input.slice(start, start + length + 1),
        variables.join(", "),
      ]),
    ),
    runtimeVersion: "OpenDSA OpenFLAP CYK · cdb4540",
  };
  return { ...result, trial };
}
