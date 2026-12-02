import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    if (specifier.startsWith("./") && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});

const { getExperimentEngine } = await import("../src/lib/experimentEngines.ts");
const { experimentEvidence } = await import("../src/lib/experiments/evidence.ts");
const { withheldLabReasons, isLabPublished } = await import("../src/lib/labQuality.ts");

// Fixed seed for stochastic simulations. Each change has an independently checkable outcome.
const variations = [
  ["pathfinding", { start: 0, goal: 1, walls: [] }, "pathLength", "1.00 / 1.00"],
  ["sorting", { values: [3, 3, -1] }, "sorted", "-1、3、3"],
  ["cpu-scheduling", { quantum: 1 }, "switches", "11"],
  ["network-transmission", { packets: 3 }, "delivered", "2"],
  ["memory-visualization", { factorialInput: 0 }, "factorial", "1"],
  ["b-plus-tree", { lower: 10, upper: 10 }, "matches", "10"],
  ["knn-classification", { query: { x: 9, y: 8 } }, "prediction", "B"],
  ["page-replacement", { frameCount: 4 }, "pageFaults", "FIFO 10 / LRU 8 / OPT 6"],
  ["hash-collisions", { capacity: 7 }, "hashConflicts", "0 / 0"],
  ["k-means", { maxIterations: 1 }, "iterations", "1"],
  ["gradient-descent", { learningRate: 0.5 }, "finalPosition", "0"],
  ["tree-traversal", { nodes: [0] }, "treeNodes", "1"],
  ["graph-traversal", { startVertex: 5 }, "bfsOrder", "5"],
  ["deadlock-avoidance", { request: [0, 0, 3] }, "bankDecision", "超出声明需求"],
  ["tcp-congestion", { signals: ["timeout"] }, "finalWindow", "1.00 MSS"],
  ["dynamic-routing", { newCost: 1 }, "routeCostChange", "4 → 3"],
  ["memory-allocation", { heapSize: 40 }, "allocationFailures", "0 / 0"],
  ["transaction-concurrency", { initialRows: [-3, 42] }, "finalCommitted", "40, 42 / 30, 42"],
];

for (const [id, changes, metric, expected] of variations) {
  test(`${id} recomputes its measured outcome after an input change`, () => {
    const engine = getExperimentEngine(id);
    const preset = engine.preset(1);
    const initial = experimentEvidence(engine.execute(preset));
    const actual = experimentEvidence(engine.execute({ ...preset, ...changes }));
    assert.notEqual(initial[metric], expected);
    assert.equal(actual[metric], expected);
  });
}

test("withheld engines remain resolvable for historical records", () => {
  for (const id of Object.keys(withheldLabReasons)) {
    assert.equal(isLabPublished(id), false);
    const engine = getExperimentEngine(id, 1);
    assert.ok(engine.execute(engine.preset(1)));
  }
  assert.equal(isLabPublished("sorting"), true);
});
