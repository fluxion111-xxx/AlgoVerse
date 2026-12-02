export function parseGitActions(source: string): string[][] {
  if (typeof source !== "string" || source.length > 2048) throw Error("操作记录超过上限。");
  const ops: unknown = JSON.parse(source);
  if (!Array.isArray(ops) || ops.length > 32) throw Error("每轮最多 32 步。");
  for (const op of ops) {
    if (!Array.isArray(op)) throw Error("无效 Git 操作。");
    const [name, arg] = op;
    if (name === "add" && op.length === 1) continue;
    if (op.length !== 2 || typeof arg !== "string" || arg.length > 160) throw Error("无效 Git 参数。");
    if (name === "write" || (name === "commit" && arg.trim())) continue;
    if (["branch", "checkout", "merge"].includes(name) && /^[a-z][a-z0-9-]{0,23}$/.test(arg)) continue;
    throw Error("无法执行此操作。");
  }
  return ops;
}
