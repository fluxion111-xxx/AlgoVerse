import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

registerHooks({
  resolve(id, context, next) {
    if (id.startsWith("@/")) return next(pathToFileURL(resolve("src", id.slice(2) + ".ts")).href, context);
    if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts", context);
    return next(id, context);
  },
});

const { labSpaces } = await import("../src/lib/labSpaces.ts");
const { labDirectory } = await import("../src/lib/experimentCatalog.ts");
const { nativeLessons } = await import("../src/app/experiments/professional.ts");
const { labCaseLevel } = await import("../src/lib/experiments/labCaseLevel.ts");
const { networkDeepCases } = await import("../src/lib/experiments/networkDeepCases.ts");
const { structureDeepCases } = await import("../src/lib/experiments/structureDeepCases.ts");
const { programDeepCases } = await import("../src/lib/experiments/programDeepCases.ts");
const { databaseDeepCases } = await import("../src/lib/experiments/databaseDeepCases.ts");
const { circuitDeepCases } = await import("../src/lib/experiments/circuitDeepCases.ts");
const { analysisDeepCases, parserReuseCases } = await import("../src/lib/experiments/analysisDeepCases.ts");
const { databaseReuseCases } = await import("../src/lib/experiments/databaseDeepCases.ts");
const { trainingDeepCases } = await import("../src/lib/experiments/trainingDeepCases.ts");
const { programReuseCases } = await import("../src/lib/experiments/programDeepCases.ts");
const { gitReuseCases } = await import("../src/lib/experiments/gitGraphCases.ts");
const { raftReuseCases } = await import("../src/lib/experiments/raftReuseCases.ts");
const { systemReuseCases } = await import("../src/lib/experiments/systemReuseCases.ts");
const { graphicsReuseIds } = await import("../src/lib/experiments/graphicsReuseCases.ts");
const previousAdditions = new Set([
  ...networkDeepCases.concat(structureDeepCases, programDeepCases, databaseDeepCases, circuitDeepCases, analysisDeepCases).map(({id})=>id),
  "cpu-static-priority-starvation","cpu-foreground-preempts","git-two-parent-selectors","git-reset-saved-ref",
  "raft-conflicting-suffix","render-projected-decal",
]);
const additions = new Set([
  ...[parserReuseCases, databaseReuseCases, trainingDeepCases, programReuseCases, gitReuseCases, raftReuseCases, systemReuseCases]
    .flatMap(cases => cases.map(({ id }) => id)),
  ...graphicsReuseIds,
  ...("borrow nand-basis carry-lookahead signed-overflow carry-save popcount saturating-add conditional-negation logic-select complement-check"
    .split(" ").map(id => "digital-" + id)),
  ...("dfs-tree topo-finish dijkstra-relax btree-delete bucket-distribution heap-sort-suffix hash-bucket-overflow queens-pruning fibonacci-table coordinate-frame"
    .split(" ").map(id => "struct-" + id)),
  ...("link-coding link-framing link-domains gs-filters gs-stepping rip-metric ospf-cost bgp-path udp-unreachable nat-portforward"
    .split(" ").map(id => "net-" + id)),
]);
const migrations = new Set(["gradient-descent","classification-threshold"]);
const browserSuites = [
  "check-program-curriculum", "check-focused-experiments", "check-graphical-classrooms", "check-sequential-circuits", "check-raft-cases",
  "check-program-lessons", "check-structure-native-cases", "check-database-cases",
  "check-render-and-query-cases", "check-model-inspection", "check-visual-analysis", "check-course-migration",
  "check-graphics-catalog", "check-structure-expansion", "check-network-expansion", "check-database-expansion",
  "check-circuit-expansion", "check-course-expansion-interactions", "check-training-reuse",
].map(name => ({
  name, source: readFileSync(new URL(name + ".mjs", import.meta.url), "utf8"),
}));
const levels = ["入门","基础","进阶","高级"];
const byLevel = item=>labCaseLevel(item.space,item.id,item.topics[0]?.topic.teaching?.difficulty ?? item.topics[0]?.topic.difficulty);
const covers = new Map();
for (const room of labSpaces) {
  const location = room.cover.startsWith("/cinema-assets/") ? resolve("prototype-v2/dist",room.cover.slice("/cinema-assets/".length)) : resolve("public",room.cover.slice(1));
  const hash = createHash("sha256").update(readFileSync(location)).digest("hex");
  if (covers.has(hash)) throw Error("Duplicate module cover: "+covers.get(hash)+" and "+room.id);
  covers.set(hash,room.id);
}
const ids = new Set();
const shared = new Map();
console.log("# 实验引擎复用逐课审计\n\n运行 `node scripts/audit-room-inventory.mjs` 可重新生成。沿用既有公开目录口径。自由练习及归档另计。\n");
console.log(`本轮 ${labDirectory.length - additions.size} → ${labDirectory.length} 个公开课例。11 张模块封面的 SHA-256 各异。目录卡片按模块展示封面，课例列表使用文字索引。\n`);
console.log("| 模块 | 前 → 后 | 入门 | 基础 | 进阶 | 高级 | 新增进阶 / 高级 |\n|---|---:|---:|---:|---:|---:|---:|");
for (const room of labSpaces) {
  const entries = labDirectory.filter(item=>item.space===room.id);
  const fresh = entries.filter(item=>additions.has(item.id));
  const counts = items=>levels.map(level=>items.filter(item=>byLevel(item)===level).length);
  console.log(`| ${room.name} | ${entries.length-fresh.length} → ${entries.length} | ${counts(entries).join(" | ")} | ${counts(fresh).slice(2).join(" / ")} |`);
}

const pathRuntimes = {
  "execution-lab": ["Python Tutor C Web Component + JS-Interpreter", "真实记录回放，保留原栈和对象图"],
  "circuits": ["CircuitVerse v1", "原布线图、逻辑调度与真值"],
  "training-lab": ["TensorFlow Playground", "原训练、节点热图与损失图"],
  "camera-lab": ["WebGL2 Fundamentals", "原相机或着色管线，课堂参数适配"],
  "git": ["Learn Git Branching", "原命令模拟、目标与提交动画"],
  "events": ["RaftScope", "原状态机、消息动画和时间线"],
  "parser-lab": ["Esprima", "原解析器与 AST 选择。控制流图由本站分析"],
  "structures": ["Chalmers", "原算法、控制项与操作动画"],
  "systems": ["CPU Scheduler", "原调度计算及甘特图，许可待确认"],
  "networks": ["NetSim", "原协议仿真、拓扑和抓包界面"],
};
const locallyRendered = {
  regression: ["ml.js 回归", "本地散点和残差图。保留普通最小二乘"],
  "model-inspect": ["AlgoVerse", "保留卷积逐项乘积或 PCA 投影互动"],
  model: ["AlgoVerse", "保留 KNN 邻接或 Lloyd 聚类过程"],
  clocks: ["AlgoVerse", "保留可重排消息和逐事件因果观察"],
  cyk: ["OpenDSA / OpenFLAP", "原 CYK 算法填表，本地图逐格回放"],
  "git-index": ["isomorphic-git / memfs", "真实内存仓库，保留文件状态对照"],
  pathfinding: ["AlgoVerse", "真实计算，两种算法共用可编辑网格"],
  resources: ["AlgoVerse", "真实规则的连续内存或安全序列仿真"],
  paging: ["AlgoVerse", "用固定访问串逐步比较三种策略"],
  "system-graph": ["AlgoVerse", "等待环或磁盘轨迹的独立仿真"],
  "render-studio": ["Three.js", "原几何、材质或光栅特性，本站场景"],
  "render-advanced": ["Three.js", "原 WebGL2、官方组件或注明的算法扩展"],
};
function engineOf(item, native) {
  if (native.path?.includes("evaluation=")) return ["TensorFlow Playground / D3", "留出集真实预测。D3 曲线与本站指标计算"];
  if (native.path?.startsWith("camera-lab/plane.html")) return ["AlgoVerse Canvas 2D", "按公式绘制轨迹或顶点，保留可控环境"];
  if (native.path) return pathRuntimes[native.path.split("/")[0]];
  if (native.sql) return ["PGlite / PEV2", "真实 PostgreSQL。计划模式使用 PEV2"];
  if (native.view === "program") return item.runtime?.startsWith("CPython")
    ? ["CPython", "真实 Python 行级追踪，本站栈和对象图"]
    : ["LLVM / GDB", "真实编译、断点和内存读数。按入口标注可用回放"];
  if (item.id === "render-bvh-ray-traversal" || item.id === "render-path-convergence")
    return ["Three.js / three-mesh-bvh", item.id === "render-path-convergence" ? "three-gpu-pathtracer 实际累积光路" : "真实 BVH 遍历与最近交点"];
  return locallyRendered[native.view];
}

for (const room of labSpaces) {
  const lessons = labDirectory.filter(item => item.space === room.id);
  console.log("\n## " + room.name + " · " + lessons.length + "\n\n| 课例 | 难度 | 实际引擎与复用 | 工作区或启动条件 | 专项脚本 |\n|---|---|---|---|---|");
  for (const item of lessons) {
    if (ids.has(item.id)) throw Error("Duplicate public ID: "+item.id);
    ids.add(item.id);
    const native = nativeLessons[item.id];
    if (!native || !item.topics.length) throw Error("Missing workspace or topic: " + item.id);
    if (native.path && !existsSync(resolve("public/professional", native.path.split(/[?#]/)[0]))) throw Error("Missing local asset: " + native.path);
    const entry = (native.path || native.view || native.sql).replace(/\s+/g, " ").replaceAll("|", "\\|");
    const engine = engineOf(item, native);
    if (!engine) throw Error("Unclassified engine: " + item.id);
    const suite = browserSuites.find(({source}) => source.includes('"' + item.id + '"') || source.includes("/" + item.id + '"'))?.name
      ?? (item.space==="networks" && (additions.has(item.id) || previousAdditions.has(item.id)) ? "check-network-expansion" : undefined)
      ?? (additions.has(item.id) && ["git","events","compiler","systems"].includes(item.space) ? "check-reused-workspaces" : undefined);
    const mark = additions.has(item.id) ? "（本轮新增）" : migrations.has(item.id) ? "（本轮迁移）" : "";
    console.log(`| [${item.title}](http://localhost:3000${item.route})${mark} | ${byLevel(item)} | ${engine.join(" · ")} | \`${entry}\` | ${suite?`[查看](../scripts/${suite}.mjs)`:"—"} |`);
    if (native.path) shared.set(native.path,[...(shared.get(native.path) ?? []),item.id]);
  }
}
if ([...additions].some(id=>!ids.has(id))) throw Error("New case missing from the public catalog");
console.log("\n## 本轮新增的进阶与高级课例\n");
for (const room of labSpaces) {
  const lessons = labDirectory.filter(item => item.space === room.id && additions.has(item.id));
  for (const level of ["进阶", "高级"]) {
    const titles = lessons.filter(item => byLevel(item) === level).map(item => `[${item.title}](http://localhost:3000${item.route})`);
    if (titles.length) console.log("- " + room.name + " · " + level + "（" + titles.length + "） " + titles.join("、"));
  }
}
console.log("\n## 相同启动路径\n");
const repeated = [...shared].filter(([,lessons])=>lessons.length>1);
if (!repeated.length) console.log("未发现完全相同的公开 iframe 启动地址。");
for (const [path,lessons] of repeated) console.log("- `"+path+"` · "+lessons.join("、"));
