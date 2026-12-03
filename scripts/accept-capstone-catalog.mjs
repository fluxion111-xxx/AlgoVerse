import assert from "node:assert/strict";
import {readdir,readFile,writeFile} from "node:fs/promises";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
registerHooks({resolve(id,context,next){
  if(id.startsWith("@/"))return next(pathToFileURL(resolve("src",id.slice(2)+".ts")).href,context);
  if(id.startsWith(".")&&!/\.\w+$/.test(id))return next(id+".ts",context);
  return next(id,context);
}});
const {labDirectory}=await import("../src/lib/experimentCatalog.ts");
const {labSpaces}=await import("../src/lib/labSpaces.ts");
const {labCaseLevel}=await import("../src/lib/experiments/labCaseLevel.ts");
const {nativeLessons}=await import("../src/app/experiments/professional.ts");
const levels=["入门","基础","进阶","高级"];
const level=c=>labCaseLevel(c.space,c.id,c.topics[0]?.topic.teaching?.difficulty??c.topics[0]?.topic.difficulty);
const previous=new Map();
for(const file of ["实验引擎复用逐课审计","第二轮进阶课例验收","最终扩充与全量验收"]){
  const report=await readFile("docs/"+file+".md","utf8");
  for(const hit of report.matchAll(/^\| \[([^\]]+)\]\(http:\/\/localhost:3000(\/experiments\/room\/[^/]+\/([a-z0-9-]+))\)/gm))
    previous.set(hit[3],{title:hit[1],route:hit[2]});
}
assert.equal(previous.size,650);
const catalog=new Map(labDirectory.map(c=>[c.id,c]));
assert.equal(catalog.size,labDirectory.length);
for(const [id,old] of previous){
  assert.equal(catalog.get(id)?.title,old.title,id);
  assert.equal(catalog.get(id)?.route,old.route,id);
}
const normalized=value=>value.normalize("NFKC").toLowerCase().replace(/[\s\p{P}]/gu,"");
function repeated(select){
  const seen=new Map(), pairs=[];
  for(const c of labDirectory){
    const value=select(c);
    if(value&&seen.has(value)) pairs.push([seen.get(value),c.id]);
    if(value) seen.set(value,c.id);
  }
  return pairs;
}
const duplicates={
  title:repeated(c=>normalized(c.title)),
  description:repeated(c=>normalized(c.description??"")),
  native:repeated(c=>nativeLessons[c.id]?.path),
};
const fresh=labDirectory.filter(c=>!previous.has(c.id));
const evidence={}, auxiliary={};
for(const name of await readdir(".algoverse-dev/final-course-audit")){
  if(!name.endsWith("-capstone.json"))continue;
  const result=JSON.parse(await readFile(".algoverse-dev/final-course-audit/"+name,"utf8"));
  if(name.startsWith("verify-"))Object.assign(evidence,result);
  else auxiliary[name.replace("-capstone.json","")]=result;
}
const extra=async shard=>Object.keys(JSON.parse(await readFile(".algoverse-dev/final-course-audit/check-free-practice-capstone-"+shard+".json","utf8"))).length;
const links=auxiliary["check-capstone-links"]??{};
const routes=auxiliary["check-room-catalog-routes"]??{};
const reportTotal=(rows,key)=>rows.reduce((sum,row)=>sum+row[key],0);
const summary=labSpaces.map(r=>{
  const items=labDirectory.filter(c=>c.space===r.id), added=items.filter(c=>!previous.has(c.id));
  return {name:r.name,old:items.length-added.length,added:added.length,total:items.length,
    passed:added.filter(c=>c.id in evidence).length,linked:added.filter(c=>c.id in links).length,
    difficulty:levels.map(l=>items.filter(c=>level(c)===l).length)};
});
const missing=fresh.flatMap(c=>{
  const required=[["运行对照",evidence],["知识点回链",links],["主站挂载",routes]].filter(([,records])=>!(c.id in records)).map(([label])=>label);
  return required.length?[{id:c.id,required}]:[];
});
console.log(JSON.stringify({summary,duplicates,missing,routeCount:fresh.filter(c=>c.id in routes).length}));
if(!process.argv.includes("--report"))process.exit(0);
assert.deepEqual(missing,[],"Only verified courses may be counted in the final report.");
assert.equal(Object.keys(auxiliary["check-case-library"]??{}).length,11);
assert.equal(Object.keys(auxiliary["check-workbench-navigation"]??{}).length,11);
const [themes,workbenches]=await Promise.all([extra("topics"),extra("free")]);
assert.equal(themes,6);
assert.equal(workbenches,5);
const baselineFrames=JSON.parse(await readFile(".algoverse-dev/final-course-audit/check-render-frames.json","utf8"));
const allFrames={...baselineFrames,...auxiliary["check-render-frames"]};
const distinctFrames=new Set(Object.values(allFrames).map(record=>record.split(" ")[0])).size;
assert.equal(distinctFrames,labDirectory.filter(c=>c.space==="graphics").length);
for(const entries of Object.values(duplicates))assert.deepEqual(entries.filter(group=>group.some(id=>!previous.has(id))),[]);
const sources={
  programming:"CPython 与 Clang/GDB。沿用本地隔离执行与单步追踪。",
  circuits:"CircuitVerse 原生工程、门和 D 触发器。ELK 生成原生布线。",
  database:"PGlite 执行 PostgreSQL。PEV2 展开真实执行计划。",
  learning:"TensorFlow Playground 原生训练。新增数据为有明确生成关系的合成回归样本。",
  graphics:"Three.js 原生 ShaderPass、EffectComposer 和已有帧对照。",
  git:"isomorphic-git 与 memfs。每次操作均在独立内存仓库执行。",
  events:"RaftScope 执行复制与选举。向量时钟沿用本站可编辑流程。",
  compiler:"Monaco 与 Esprima。对照源码、语法节点和解析错误。",
  structures:"Chalmers 原生图算法和动画。两张有明确约束差异的图用于比较。",
  systems:"原有 CPU Scheduler 编辑器、甘特图和统计。本站新增受控单核算法。",
  networks:"NetSim 原生会话和报文捕获。逐字节断言协议字段。",
};
const lines=["# 实验中心综合课例与运行验收","",
  "基线为上一轮发布的 650 个课例，原有标题和链接逐项核对。新增每条记录包含实际对照结果。","",
  "| 模块 | 原有 | 新增 | 总数 | 入门 | 基础 | 进阶 | 高级 | 主站对照通过 | 知识点回链 |",
  "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|"];
for(const r of summary) lines.push("| "+[r.name,r.old,r.added,r.total,...r.difficulty,r.passed,r.linked].join(" | ")+" |");
lines.push("| **合计** | "+[reportTotal(summary,"old"),reportTotal(summary,"added"),reportTotal(summary,"total"),...levels.map((_,i)=>summary.reduce((sum,r)=>sum+r.difficulty[i],0)),reportTotal(summary,"passed"),reportTotal(summary,"linked")].join(" | ")+" |");
lines.push("","## 去重与内容核对","","650 条原有标题与路由逐项一致。新增条目与全目录查重，规范化中文标题、教学说明和原生启动地址均无完全重复的组。逐课操作时进一步核对语法、分支、拓扑或调度策略的实际差异。"+distinctFrames+" 个图形工作区的默认画布均有不同的像素散列。淘汰了与已上线的窗口排除、反连接空值、累计同级行及生成器常规关闭等重叠的方案。","","## 开源引擎","","引擎版本、许可证和上一轮记录见[原有引擎验收](./最终扩充与全量验收.md)。沿用现有依赖与本地服务。","","## 自主探究与知识联动","","六个自主探究模块各增加一个可提出猜想的入口。程序执行可改关闭处理源码。模型训练可选择特征和轮数。消息与时钟可停启副本。源码分析可改循环初始化。算法与结构可自行选遍历起点。资源调度可设计到达时刻并检验空槽。知识中心回链逐项核对。","","## 主站验证");
lines.push("","主站 11 个模块通过双语目录、难度筛选、浏览器前进后退及课例切换。六个自主探究模块的全部 24 个主题通过入口和助教读数检查。五个自由工作台通过自定义操作、保存与恢复。","",fresh.length+" 个新增课例均在 localhost:3000 打开并挂载了指定引擎。浏览器操作核对了实际状态和输出。原始测试记录位于本机 .algoverse-dev/final-course-audit。","","## 各模块实测");
const mountTimes=fresh.map(c=>JSON.parse(routes[c.id]).mountMs).sort((a,b)=>a-b);
const timing=fraction=>(mountTimes[Math.ceil(fraction*mountTimes.length)-1]/1000).toFixed(2);
const reading=lines.indexOf("## 各模块实测");
lines.splice(reading,0,"开发环境加载至引擎挂载，中位数 "+timing(0.5)+" 秒，P95 "+timing(0.95)+" 秒，最慢 "+timing(1)+" 秒。测量使用本机 Chrome，包含并行浏览器回归和按需编译。","");
for(const room of labSpaces){
  lines.push("","### "+room.name,"",sources[room.id],"","| 课例 | 难度 | 知识点 | 实际对照 |","|---|---|---|---|");
  for(const c of fresh.filter(c=>c.space===room.id)){
    const observed=evidence[c.id].replaceAll("|","\\|").replaceAll("\n"," ");
    lines.push("| ["+c.title+"](http://localhost:3000"+c.route+") | "+level(c)+" | "+c.topics.map(t=>t.topic.title).join("、").replaceAll("|","\\|")+" | "+observed+" |");
  }
}
lines.push("","## 技术范围","","- Raft、数字电路、调度和网络使用教学仿真。单核调度按整数时间推进。原有 CPU Scheduler 快照的再分发许可仍待上游确认。","- Esprima 课例覆盖快照支持的 JavaScript，语法树与源码级控制流可视化不涉及运行时动态派发。","- AI 助教沿用现有 LibreChat 联动。本机验收使用测试处理器核对实验读数与草稿，不调用付费模型。","- 部分候选课例与既有课例内容重叠，或当前引擎不能支持其原教学主张，未纳入新目录。");
await writeFile("docs/综合课例与运行验收.md",lines.join("\n")+"\n");
