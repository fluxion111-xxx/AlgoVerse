import { validateProgramAst } from "./code-language.mjs";

// Use the interpreter's own parser in the worker. The editor can preflight the same grammar using Acorn.
export function createExecution(Interpreter, source) {
  if (typeof source !== "string" || source.length > 2048) throw new Error("代码上限为 2048 字。");
  const parser = new Interpreter("0;");
  const ast = parser.parse_(source, "student");
  validateProgramAst(source, ast);
  const vm = new Interpreter(ast);
  const globalScope = vm.getGlobalScope();
  const lines = source.split(/\r?\n/);
  const steps = [];
  let operations = 0;
  let deepest = 0;
  let finished = false;
  const scopeIds = new WeakMap();
  let nextScope = 1;
  function scopeId(scope) {
    if (!scopeIds.has(scope)) scopeIds.set(scope, nextScope++);
    return scopeIds.get(scope);
  }
  function values(scope) {
    return Object.fromEntries(Object.entries(scope.object.properties).filter(([name, value]) =>
      name !== "arguments" && (Number.isFinite(value) || typeof value === "boolean")));
  }
  function frame() {
    const stack = vm.getStateStack();
    const current = stack.at(-1);
    const active = new Set(stack.map((entry) => entry.scope));
    for (const scope of [...active]) {
      for (let parent = scope?.parentScope; parent; parent = parent.parentScope) active.add(parent);
    }
    active.delete(globalScope);
    active.delete(undefined);
    return {
      line: current?.node?.loc?.start?.line,
      globals: values(globalScope),
      scopes: [...active].map((scope) => ({ id: scopeId(scope),
        parent: scope.parentScope && scope.parentScope !== globalScope ? scopeId(scope.parentScope) : null,
        selected: scope === current?.scope, values: values(scope) })),
    };
  }

  function bindings(scope) {
    const parts = [];
    for (let s = scope; s; s = s.parentScope) {
      const values = Object.entries(s.object.properties).filter(([name, value]) =>
        name !== "arguments" && (typeof value === "number" || typeof value === "boolean"));
      if (values.some(([, value]) => typeof value === "number" && !Number.isFinite(value))) throw new Error("变量超出有限数值范围。");
      if (values.length) parts.push((s === globalScope ? "全局 " : "局部 ") + values.map(([k,v]) => k + "=" + v).join("  "));
    }
    return parts.join(" ｜ ") || "尚无数值";
  }
  function advance() {
    if (finished) return;
    while (++operations <= 12000) {
      if (!vm.step()) {
        finished = true;
        steps.push(["结束", "0", bindings(globalScope), "程序执行完毕"]);
        return;
      }
      const stack = vm.getStateStack();
      const top = stack[stack.length - 1];
      if (!top || ["Program", "BlockStatement", "FunctionDeclaration"].includes(top.node.type)) continue;
      const line = top.node.loc?.start.line;
      if (!line) continue;
      const depth = new Set(stack.map(frame => frame.scope).filter(scope => scope && scope !== globalScope)).size;
      if (depth > 32) throw new Error("调用层数超出 32 层。");
      deepest = Math.max(deepest, depth);
      const row = [String(line), String(depth), bindings(top.scope), lines[line - 1]?.trim() || ""];
      const last = steps.at(-1);
      if (last && row.every((v,i) => v === last[i])) continue;
      if (steps.length >= 399) throw new Error("轨迹太长，请缩小输入。");
      steps.push(row);
      return;
    }
    throw new Error("步数超限，请检查循环。");
  }
  function trial() {
    if (!finished) throw new Error("请先运行到结束。");
    const answer = globalScope.object.properties.result;
    return { parameters: { source }, metrics: { "结果 result": typeof answer === "number" || typeof answer === "boolean" ? String(answer) : "未赋值",
      "解释器步数": operations, "最深调用层": deepest }, steps, columns: ["下一行", "调用层", "可见变量", "源码"], runtimeVersion: "JS-Interpreter 6.0.2" };
  }
  return { advance, trial, steps, frame, get finished() { return finished; } };
}
