import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry, Matrix4 } from "three";
import { clipNearPlane } from "../src/lib/studios/clipGeometry.ts";
import { registerHooks } from "node:module";
registerHooks({
  resolve(id, ctx, next) {
    if (id.startsWith(".") && !/\.[cm]?[jt]s$/.test(id) && ctx.parentURL?.includes("/src/"))
      return next(id + ".ts", ctx);
    return next(id, ctx);
  },
});
const { runGit } = await import("../src/lib/studios/git.ts");
import { clockRelation, simulateEvents } from "../src/lib/studios/events.ts";
import { parseSyntax } from "../src/lib/studios/syntax.ts";
import { gitTasks } from "../src/lib/labTasks/git.ts";

test("software rendering clips faces at the same near plane as the projected vertex data", () => {
  const cube = new BoxGeometry(2, 2, 2),
    model = new Matrix4();
  const partial = clipNearPlane(cube, model, 0),
    empty = clipNearPlane(cube, model, -2);
  const positions = partial.getAttribute("position");
  assert.ok(positions.count > 0);
  for (let i = 0; i < positions.count; i++) assert.ok(positions.getZ(i) <= 0);
  assert.equal(empty.getAttribute("position").count, 0);
  cube.dispose();
  partial.dispose();
  empty.dispose();
});
test("Git stores the index blob independently from notes.txt and HEAD", async () => {
  const ops = JSON.parse(gitTasks[0].starter);
  const before = await runGit(JSON.stringify(ops));
  assert.deepEqual(before.trial.steps.at(-1).slice(2, 5), ["版本二", "版本一", "初始笔记"]);
  const after = await runGit(JSON.stringify([...ops, ["commit", "只提交暂存版本"]]));
  assert.deepEqual(after.trial.steps.at(-1).slice(2, 5), ["版本二", "版本一", "版本一"]);
  assert.equal(after.log.length, 2);
  assert.equal((await runGit("[]")).log.length, 1);
});
test("a fast forward moves the ref to the existing commit; divergent refs reject", async () => {
  const ops = JSON.parse(gitTasks[1].starter);
  const merged = await runGit(JSON.stringify([...ops, ["merge", "topic"]]));
  assert.deepEqual(
    merged.branches.map((b) => b.oid),
    [merged.log[0].oid, merged.log[0].oid],
  );
  assert.equal(merged.log.length, 2);
  await assert.rejects(
    runGit(
      JSON.stringify([...ops, ["write", "另一个版本"], ["add"], ["commit", "并行修改"], ["merge", "topic"]]),
    ),
  );
  await assert.rejects(runGit(JSON.stringify([["branch", "../../outside"]])));
});
test("selectively delivered messages carry the sender's vector snapshot", () => {
  const ops = [
    ["local", 0],
    ["send", 0, 1],
    ["send", 0, 2],
    ["local", 2],
    ["deliver", 1],
  ];
  const sim = simulateEvents(ops);
  assert.deepEqual(sim.clocks[1], { time: 3, vector: [2, 1, 0] });
  assert.equal(clockRelation(sim.trace[1].vector, sim.trace[3].vector), "并发");
  assert.equal(clockRelation(sim.trace[1].vector, sim.trace[4].vector), "先发生");
  assert.equal(sim.pending[0].id, 2);
  assert.throws(() => simulateEvents([...ops, ["deliver", 1]]));
});
test("Acorn spans select the original token and reparent operators after parentheses", () => {
  const source = "let ifx = 2 + 3 * 4;",
    { tokens, nodes } = parseSyntax(source);
  assert.equal(source.slice(tokens[1].start, tokens[1].end), "ifx");
  const ops = (ns) => ns.filter((n) => n.kind === "BinaryExpression").map((n) => n.operator);
  assert.deepEqual(ops(nodes), ["+", "*"]);
  assert.deepEqual(ops(parseSyntax("let ifx = (2 + 3) * 4;").nodes), ["*", "+"]);
  assert.throws(() => parseSyntax("let = ;"));
});
