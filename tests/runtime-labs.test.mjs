import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { measurePlan } from "../public/lab-runtime/postgres-plan.mjs";
import fullAdder from "../src/components/experiments/runtime/full-adder.cjs";

test("PGlite executes the same query with and without an index", async () => {
  const results = [];
  for (const indexed of [false, true]) {
    const db = new PGlite();
    try {
      results.push(await measurePlan(db, { rows: 12000, upper: 1, indexed }));
    } finally {
      await db.close();
    }
  }
  assert.equal(results[0].metrics["返回行数"], 12);
  assert.equal(results[1].metrics["返回行数"], 12);
  assert.equal(results[0].metrics["根节点"], "Seq Scan");
  assert.ok(results[1].steps.some(row => row.includes("orders_bucket_idx")));
  assert.ok(results.every(result => result.runtimeVersion.includes("PostgreSQL 19.0")));
});

test("query-plan trials reject out-of-range controls before allocating a table", async () => {
  await assert.rejects(measurePlan(null, { rows: 100000000, upper: 1, indexed: true }));
});

test("DigitalJS settles all eight full-adder input states", () => {
  for (let i = 0; i < 8; i += 1) {
    const input = i.toString(2).padStart(3, "0");
    const ones = [...input].filter(value => value === "1").length;
    const result = fullAdder.runFullAdder(input);
    assert.equal(result.metrics["和位"], ones % 2);
    assert.equal(result.metrics["进位"], Math.floor(ones / 2));
    assert.deepEqual(result.steps.at(-1).slice(1), [String(ones % 2), String(Math.floor(ones / 2))]);
  }
  assert.throws(() => fullAdder.runFullAdder("12x"));
});
