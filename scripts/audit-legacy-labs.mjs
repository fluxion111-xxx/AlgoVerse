// Derive the disposition ledger from real runs of the registered legacy versions.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { parseExpressionAt } from "acorn";

registerHooks({resolve(specifier,ctx,next){
  if(specifier.startsWith("./") && !/\.[cm]?[jt]s$/.test(specifier) && ctx.parentURL?.includes("/src/")) return next(specifier+".ts",ctx);
  return next(specifier,ctx);
}});
const {registeredEngines}=await import("../src/lib/experimentEngines.ts");
const {experimentEvidence}=await import("../src/lib/experiments/evidence.ts");
const url=path=>new URL("../"+path,import.meta.url);
async function fixture(path,marker) {
  const code=await readFile(url(path),"utf8");
  const at=code.indexOf(marker);
  assert.ok(at>=0);
  const ast=parseExpressionAt(code,at+marker.length,{ecmaVersion:"latest"});
  function literal(n) {
    switch(n.type) {
      case "Literal":return n.value;
      case "ArrayExpression":return n.elements.map(literal);
      case "ObjectExpression":return Object.fromEntries(n.properties.map(p=>[p.key.name??p.key.value,literal(p.value)]));
      case "UnaryExpression":if(n.operator==="-") return -literal(n.argument);
    }
    throw Error("Unsupported fixture: "+n.type);
  }
  return literal(ast);
}
const legacyCases=await fixture("tests/creator-planning.test.mjs","const cases = ");
const nativeCases=new Map((await fixture("tests/lab-quality.test.mjs","const variations = ")).map(([id,...row])=>[id,row]));
const replacements={
  "sql-grouping":["sql-group-workshop","筛行、分组和 HAVING 改由 PostgreSQL 执行。"],
  "sql-null":["sql-null-workshop","等值判断与 IS NULL 改由 PostgreSQL 执行。"],
  "outer-join-filter":["sql-join-workshop","在 SQL 中移动右表条件，观察空行是否保留。"],
  "linear-regression":["train-fit-residual","实际拟合斜率、截距与预测值，另可调整留出集。"],
  "git-snapshot":["git-index-worktree","真实仓库区分工作树、索引与提交对象。"],
};
const doc=[
  "# 旧实验逐项处置",
  "",
  "本表记录 162 个既有引擎的公开处置。18 个保留，144 个归档。归档项中 5 个有新的直接教学入口。旧 ID、版本和结果继续支持历史读取。新任务都使用各自的 ID，不改写旧记录。",
  "",
  "每行都执行了预设与一次改参。表中数值来自引擎运行结果。脚本逐项核对测试用例中的预期指标。可在仓库根目录运行 `node scripts/audit-legacy-labs.mjs --check` 复核全文。",
  "",
  "## 专用实验",
  "",
  "这 18 个引擎有独立的参数与过程视图。排序展示逐步交换，调度展示时间线，树和图展示访问顺序。保留结果结构和历史入口。[专用引擎用例](../tests/lab-quality.test.mjs)",
  "",
  "| ID | 实验 | 改参 | 观察指标 | 预设 → 改参 |",
  "| --- | --- | --- | --- | --- |",
];
const escape=v=>String(v).replaceAll("|","\\|").replaceAll("\n"," ");
const code=v=>"`"+escape(v)+"`";
function printRow(values) {doc.push("| "+values.join(" | ")+" |");}
const extensionRows=[];
for(const e of registeredEngines) {
  const preset=e.preset(1);
  const first=experimentEvidence(e.execute(preset));
  if(nativeCases.has(e.id)) {
    const [changes,key,expected]=nativeCases.get(e.id);
    const last=experimentEvidence(e.execute({...preset,...changes}));
    assert.equal(last[key],expected,e.id);assert.notEqual(first[key],last[key],e.id);
    printRow([code(e.id),escape(e.creator.title),code(JSON.stringify(changes)),code(key),escape(first[key])+" → "+escape(last[key])]);
    continue;
  }
  const [field,value,before,after]=legacyCases[e.id];
  const edited=e.execute({...preset,[field]:value});
  const last=experimentEvidence(edited);
  for(const [key,expected] of Object.entries(before)) assert.equal(first[key],expected,e.id+"/"+key);
  for(const [key,expected] of Object.entries(after)) assert.equal(last[key],expected,e.id+"/"+key);
  const key=Object.keys(after).find(key=>last[key]!==first[key]) ?? Object.keys(first).find(key=>last[key]!==first[key]);
  assert.ok(key,e.id);
  const action=replacements[e.id];
  const reason=e.id==="variable-scope"?"仅从三个参数取值；未执行符号查找。":e.id==="context-exit"?"清理计数由输入推导；未执行资源协议。":
    action?code(action[0])+" · "+action[1]:"仅保留历史模型。";
  extensionRows.push([code(e.id),escape(e.creator.title),code(field+"="+JSON.stringify(value)),escape(e.curriculum.metricLabels[key]??key)+" · "+escape(first[key])+" → "+escape(last[key]),edited.steps.length,reason.replaceAll("；","。")]);
}
assert.equal(registeredEngines.length,162);assert.equal(nativeCases.size,18);assert.equal(extensionRows.length,144);
doc.push("","## 归档模型","","这 144 个引擎统一使用字段表与步骤表。每行给出变更输入、可复算的指标和改参后的步骤数。归档决定针对交互与教学范围。算法能够算出结果仍有历史复习价值。[公共接口](../src/lib/experiments/curriculumLab.ts) · [逐项对照输入](../tests/creator-planning.test.mjs)",
  "","同主题的内容只有在新任务覆盖原核心操作时才列为替代。C/C++ 作用域与 JS 闭包、TCP 握手与逻辑时钟均保留各自边界。","",
  "| 旧 ID | 实验 | 改参 | 指标 · 预设 → 改参 | 步数 | 去向 |","| --- | --- | --- | --- | ---: | --- |");
extensionRows.forEach(printRow);
const body=doc.join("\n")+"\n";
const dest=url("docs/旧实验逐项处置.md");
if(process.argv.includes("--check")) assert.equal((await readFile(dest,"utf8")).replaceAll("\r\n","\n"),body);
else await writeFile(dest,body,"utf8");
console.log("162 个引擎，324 次执行，18 个保留，144 个归档，5 项直接替代。");
