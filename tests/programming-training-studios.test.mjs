import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFile } from "node:fs/promises";
import Interpreter from "js-interpreter";
import { createExecution } from "../public/lab-runtime/program-execution.mjs";

registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL?.includes("/src/")) {
    return next(specifier + ".ts", context);
  }
  return next(specifier, context);
} });
const { programmingTasks } = await import("../src/lib/labTasks/programming.ts");
const { learningTasks } = await import("../src/lib/labTasks/learning.ts");
const { validateProgramSource, parseTrainingSource } = await import("../src/lib/labTasks/studioInputs.ts");
const { trainRegression } = await import("../src/lib/labTasks/trainRegression.ts");
const { isRuntimeTrial } = await import("../src/lib/runtimeTrial.ts");

function execute(source) {
  validateProgramSource(source);
  const vm = createExecution(Interpreter, source);
  while (!vm.finished) vm.advance();
  const trial = vm.trial();
  assert.equal(isRuntimeTrial(trial), true);
  return trial;
}

test("published worker runtime matches the pinned package byte for byte", async () => {
  assert.deepEqual(await readFile(new URL("../public/lab-runtime/js-interpreter.min.js", import.meta.url)),
    await readFile(new URL("../node_modules/js-interpreter/lib/js-interpreter.min.js", import.meta.url)));
});
test("all three programs run, retaining their arithmetic, call stack and nested bindings", () => {
  const [loop, stack, closure] = programmingTasks.map(task => execute(task.starter));
  assert.equal(loop.metrics["结果 result"], "15");
  assert.equal(stack.metrics["结果 result"], "120");
  assert.equal(stack.metrics["最深调用层"], 5);
  assert.equal(closure.metrics["结果 result"], "16");
  assert.ok(closure.steps.some(row => row[2].includes("x=3") && row[2].includes("全局 x=10")));
  assert.equal(execute(programmingTasks[0].starter.replace("limit = 5","limit = 7")).metrics["结果 result"], "28");
});
test("a single step pauses the interpreter and the next advance resumes it", () => {
  const vm = createExecution(Interpreter, "var x=1;\nx+=2;\nvar result=x;");
  vm.advance();
  assert.equal(vm.steps.length, 1);
  assert.equal(vm.finished, false);
  assert.throws(() => vm.trial());
  vm.advance();
  assert.equal(vm.steps.length, 2);
  while (!vm.finished) vm.advance();
  assert.equal(vm.trial().metrics["结果 result"], "3");
});
test("the proposal validator and worker permit only local numeric programs", () => {
  for (const source of ["var x={};", "var x='hello';", "unlisted(1);", "var x = this;", "var x = Math.random();", "var x = 3; x.value;"]) {
    assert.throws(() => validateProgramSource(source));
    assert.throws(() => createExecution(Interpreter, source));
  }
  assert.throws(() => execute("while(true){}"), /步数/);
  assert.throws(() => execute("function f(n){return f(n+1);} var result=f(0);"), /调用层/);
});
test("each ml.js lesson computes a fresh fit, per-prefix curve, holdout score and prediction", () => {
  for (const task of learningTasks) {
    const input = parseTrainingSource(task.starter);
    const trial = trainRegression(task.starter);
    assert.equal(isRuntimeTrial(trial), true);
    assert.equal(trial.parameters.source, task.starter);
    assert.equal(trial.steps.length, input.trainCount - 1);
    assert.equal(Number(trial.steps.at(-1)[0]), input.trainCount);
  }
  const baseline = trainRegression(learningTasks[0].starter);
  assert.deepEqual(Object.values(baseline.metrics), [2,1,0,0,13]);
  const sample = parseTrainingSource(learningTasks[0].starter);
  sample.samples.at(-1)[1] += 4;
  const changed = trainRegression(JSON.stringify(sample));
  assert.equal(changed.metrics["留出均方误差"], 8);
  assert.equal(changed.metrics["斜率"], 2);
  sample.samples[0][1] += 10;
  assert.notEqual(trainRegression(JSON.stringify(sample)).metrics["斜率"], 2);
});
test("regression rejects malformed or degenerate data and always leaves a holdout", () => {
  for (const change of [{ samples: [[1,1],[1,2],[2,3]] }, { trainCount: 3 }, { predictAt: "2" }, { extra: 4 }]) {
    assert.throws(() => trainRegression(JSON.stringify({ samples:[[0,1],[1,2],[2,3]], trainCount:2, predictAt:0, ...change })));
  }
});

test("the extracted Playground engine learns XOR with a nonlinear hidden layer", async () => {
  const {xorTask}=await import("../src/lib/labTasks/learning.ts");
  const {trainXor}=await import("../src/lib/studios/xor.ts");
  const linear=trainXor(xorTask.starter).trial;
  const nonlinear=trainXor(xorTask.starter.replace('"linear"','"tanh"')).trial;
  assert.equal(isRuntimeTrial(nonlinear),true);
  assert.equal(linear.metrics["Held-out size"],16);
  assert.ok(nonlinear.metrics["Held-out loss"]<linear.metrics["Held-out loss"]);
  assert.equal(nonlinear.metrics["Held-out correct"],16);
  assert.throws(()=>trainXor(xorTask.starter.replace('120','250')));
});

test("OpenFLAP computes variable sets and a derivation from the supplied productions", async () => {
  const {cykTask}=await import("../src/lib/labTasks/compiler.ts");
  const {parseCyk}=await import("../src/lib/studios/cyk.ts");
  const input=JSON.parse(cykTask.starter);
  const accepted=parseCyk(cykTask.starter);
  assert.equal(accepted.accepted,true);
  assert.ok(accepted.table.at(-1)[0].includes("S"));
  assert.equal(accepted.tree.symbol,"S");
  assert.equal(parseCyk(JSON.stringify({...input,input:"abab"})).accepted,false);
  assert.equal(parseCyk(JSON.stringify({grammar:"S -> λ",input:""})).accepted,true);
  assert.throws(()=>parseCyk(JSON.stringify({...input,grammar:"S -> aB"})),/CNF/);
});
