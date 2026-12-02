import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { runStudioSql, validateStudioSql } from "../public/lab-runtime/sql-studio.mjs";
import { databaseTasks } from "../src/lib/labTasks/database.ts";
import { circuitTasks } from "../src/lib/labTasks/circuits.ts";
import { parseNetlist } from "../src/lib/labTasks/netlist.ts";

registerHooks({resolve(specifier,ctx,next) {
  if((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[cm]?[jt]s$/.test(specifier) && ctx.parentURL?.includes("/src/")) return next(specifier+".ts",ctx);
  return next(specifier,ctx);
}});
const {runCircuit}=await import("../src/components/experiments/studios/runCircuit.ts");
const {isRuntimeTrial}=await import("../src/lib/runtimeTrial.ts");

// Use a fresh database for every query, as the browser worker does.
async function query(source) {
  const db=new PGlite();
  try {
    const trial=await runStudioSql(db,source,2000);
    assert.ok(isRuntimeTrial(trial));
    assert.equal(trial.parameters.source,source);
    return trial;
  } finally {await db.close();}
}
test("PostgreSQL changes its plan when the edited SQL creates an index",async()=>{
  const source=databaseTasks[0].starter;
  const plain=await query(source);
  const indexed=await query("CREATE INDEX orders_ix ON orders(bucket);\n"+source);
  assert.equal(plain.metrics["根节点"],"Seq Scan");
  assert.ok(indexed.steps.some(row=>row.includes("orders_ix")));
  assert.equal(plain.metrics["返回行数"],indexed.metrics["返回行数"]);
});
test("grouping, join type and null predicates change real rows",async()=>{
  const group=await query(databaseTasks[1].starter);
  assert.equal(group.steps.length,3);
  assert.deepEqual(group.columns,["status","n","total"]);
  assert.ok(group.steps.every(row=>Number(row[2])>0));
  const source=databaseTasks[2].starter;
  const outer=await query(source);
  const inner=await query(source.replace("LEFT JOIN","INNER JOIN"));
  assert.equal(outer.steps.filter(row=>row[1]==="0").length,8);
  assert.equal(inner.steps.filter(row=>row[1]==="0").length,0);
  const on=source.replace("o.customer_id","o.customer_id AND o.amount > 150");
  const where=on.replace("AND o.amount","WHERE o.amount");
  assert.equal((await query(on)).steps.length,12);
  assert.equal((await query(where)).steps.length,0);
  assert.deepEqual((await query(databaseTasks[3].starter)).steps,[["0"]]);
  assert.deepEqual((await query(databaseTasks[3].starter.replace("= NULL","IS NULL"))).steps,[["400"]]);
});
test("ordinary queries return at most 80 rows",async()=>{
  const t=await query("select id from orders order by id");
  assert.equal(t.metrics["返回行数"],2000);
  assert.equal(t.steps.length,80);
});
test("rejects non-classroom SQL, extra statements and Cartesian joins",()=>{
  for(const sql of ["SELECT * FROM unrelated","CREATE EXTENSION foo;SELECT * FROM orders","SELECT current_database() FROM orders",
    "SELECT * FROM orders; SELECT * FROM customers","SELECT * FROM customers, orders","SELECT * FROM orders o JOIN orders c ON o.id = c.id",
    "SELECT * FROM customers c JOIN orders o ON c.id = o.customer_id OR TRUE"]) {
    assert.throws(()=>validateStudioSql(sql),sql);
  }
});
test("DigitalJS runs the full truth table for each editable starter",()=>{
  for(const task of circuitTasks) {
    const net=parseNetlist(task.starter);
    const width=net.nodes.filter(n=>n.type==="Input").length;
    const trial=runCircuit(task.starter,"0".repeat(width),task.id);
    assert.ok(isRuntimeTrial(trial));
    assert.equal(trial.parameters.source,task.starter);
    assert.equal(trial.metrics["真值表匹配"],2**width+"/"+2**width);
  }
});
test("rewiring the multiplexer changes outputs and the checked truth table",()=>{
  const task=circuitTasks[1], net=parseNetlist(task.starter);
  const original=runCircuit(task.starter,"010",task.id);
  net.wires=net.wires.map(([a,b,p])=>[b==="l" && a==="a"?"b":a,b,p]);
  const edited=runCircuit(JSON.stringify(net),"010",task.id);
  assert.equal(original.metrics.y,0);
  assert.equal(edited.metrics.y,1);
  assert.equal(edited.metrics["真值表匹配"],"6/8");
  net.wires.pop();
  assert.doesNotThrow(()=>parseNetlist(JSON.stringify(net),false));
  assert.throws(()=>runCircuit(JSON.stringify(net),"010",task.id));
});
test("an internal wire cannot create a cycle",()=>{
  const net=parseNetlist(circuitTasks[2].starter);
  net.wires[0]=["inv","both",0];
  assert.throws(()=>parseNetlist(JSON.stringify(net)),/成环/);
});
