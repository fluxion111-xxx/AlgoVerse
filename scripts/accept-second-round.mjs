import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync,spawn} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

registerHooks({resolve(id,ctx,next){
 if(id.startsWith("@/"))return next(pathToFileURL(resolve("src",id.slice(2)+".ts")).href,ctx);
 if(id.startsWith(".")&&!/\.\w+$/.test(id))return next(id+".ts",ctx);
 return next(id,ctx);
}});
const {labDirectory}=await import("../src/lib/experimentCatalog.ts");
const {labSpaces}=await import("../src/lib/labSpaces.ts");
const {nativeLessons}=await import("../src/app/experiments/professional.ts");
const {labCaseLevel}=await import("../src/lib/experiments/labCaseLevel.ts");
const {secondGit}=await import("../src/lib/experiments/secondRoundGit.ts");
const baseline=await readFile("docs/实验引擎复用逐课审计.md","utf8");
const previous=new Set([...baseline.matchAll(/^\| \[.*?\]\(http:\/\/localhost:3000\/experiments\/room\/[^/]+\/([^?)]+)\)/gm)].map(m=>m[1]));
assert.equal(previous.size,317);
const ids=new Set(labDirectory.map(c=>c.id));
assert.equal(ids.size,labDirectory.length);
for(const id of previous)assert.ok(ids.has(id),"missing original course "+id);
const fresh=labDirectory.filter(c=>!previous.has(c.id) && !/(^|-)final-/.test(c.id));
assert.equal(fresh.length,165);
const freshIds=new Set(fresh.map(c=>c.id)),gitIds=new Set(secondGit.map(c=>c.id));
const titles=new Set(labDirectory.filter(c=>previous.has(c.id)).map(c=>c.title));
const previousPaths=new Set(labDirectory.filter(c=>previous.has(c.id)).map(c=>nativeLessons[c.id]?.path).filter(Boolean));
const coursePath=new Set(),hashes=new Set();
for(const course of fresh){
 assert.ok(/(^|-)r2-/.test(course.id)||gitIds.has(course.id),course.id);
 assert.ok(!titles.has(course.title),course.title);titles.add(course.title);
 assert.ok(["进阶","高级"].includes(labCaseLevel(course.space,course.id)),course.id);
 assert.ok(nativeLessons[course.id] && course.route==="/experiments/room/"+course.space+"/"+course.id);
 const path=nativeLessons[course.id].path;
 if(path){assert.ok(!previousPaths.has(path)&&!coursePath.has(path),"duplicate engine configuration "+path);coursePath.add(path);}
}
for(const {cover} of labSpaces){
 const file=cover.startsWith("/cinema-assets/")?resolve("prototype-v2/dist",cover.slice("/cinema-assets/".length)):resolve("public",cover.slice(1));
 const hash=createHash("sha256").update(await readFile(file)).digest("hex");
 assert.ok(!hashes.has(hash));hashes.add(hash);
}
const batches=[
 ["check-second-programs","programming"],["check-circuit-expansion","circuits"],["check-second-sql","database"],
 ["check-second-training","learning"],["check-second-graphics","graphics"],["check-reused-workspaces","git"],
 ["check-second-raft","events"],["check-second-parser","compiler"],["check-second-structures","structures"],
 ["check-second-systems","systems",id=>id.startsWith("cpu-")],["check-second-memory","systems",id=>!id.startsWith("cpu-")],["check-second-networks","networks"]
];
const results=new Map();
async function run(script,args,env={}){
 const child=spawn(process.execPath,["scripts/"+script+".mjs",...args],{windowsHide:true,env:{...process.env,...env},stdio:["ignore","pipe","pipe"]});
 let stdout="",stderr="";
 child.stdout.on("data",b=>stdout+=b);child.stderr.on("data",b=>stderr+=b);
 const code=await new Promise((ok,fail)=>{child.on("error",fail);child.on("close",ok);});
 if(code!==0){
  const diagnostic=(stdout+"\n"+stderr).split(/\r?\n/).filter(s=>s&&!s.startsWith("PASS "));
  const error=new Error(script+"\n"+diagnostic.map(s=>s.slice(0,700)).slice(-24).join("\n"));
  error.passed=stdout.split(/\r?\n/).filter(s=>s.startsWith("PASS "));
  throw error;
 }
 return stdout;
}
const selected=process.argv.slice(2);
if (selected.includes("--catalog")){console.log("Original",previous.size,"new",fresh.length,"published",ids.size,"unique covers",hashes.size);process.exit(0);}
// Tying local evidence to the checkout prevents resuming with different lessons or checks.
const fingerprint=createHash("sha256").update(execFileSync("git",["rev-parse","HEAD"]));
const changed=execFileSync("git",["ls-files","-m","-o","--exclude-standard","-z","--","src","public/professional","scripts","integration/program-runner","package-lock.json"],{encoding:"utf8"}).split("\0").filter(Boolean).sort();
for(const path of changed){
 fingerprint.update(path+"\0");
 try{fingerprint.update(await readFile(path));}catch(error){if(error.code!=="ENOENT")throw error;fingerprint.update("deleted");}
}
const evidenceDir=resolve(".algoverse-dev","round-two-evidence",fingerprint.digest("hex"));
await mkdir(evidenceDir,{recursive:true});
const resume=selected.includes("--resume");
const failures=[];
for(const [script,space,filter=()=>true] of batches){
 const group=fresh.filter(c=>c.space===space&&filter(c.id));
 const logFile=resolve(evidenceDir,script+".json");
 let measured={};
 if(resume){
  try{measured=JSON.parse(await readFile(logFile,"utf8"));}catch(error){if(error.code!=="ENOENT")throw error;}
 }
 const pending=()=>group.filter(c=>!Object.hasOwn(measured,c.id));
 for(let attempt=1;attempt<=2 && pending().length;attempt++){
  const subset=pending();
  let log;
  try{log=await run(script,subset.map(c=>c.id));}
  catch(error){log=(error.passed??[]).join("\n");console.error("CHECK",space,error.message.split("\n").slice(0,4).join(" "));}
  const lines=log.split(/\r?\n/);
  for(const course of subset){
   const prefix="PASS "+course.id;
   const line=lines.find(s=>s===prefix||s.startsWith(prefix+" "));
   if(line)measured[course.id]=line.slice(prefix.length).trim()||(space==="git"?"原生目标图匹配，solved = true":"通过");
  }
  await writeFile(logFile,JSON.stringify(measured,null,2)+"\n");
 }
 if(pending().length){failures.push(...pending().map(c=>c.id));continue;}
 for(const course of group)results.set(course.id,measured[course.id]);
 console.log("PASS",space,script,group.length);
}
assert.deepEqual(failures,[],"Missing runtime evidence: "+failures.join(", "));
assert.equal(results.size,freshIds.size);
const menus=await run("check-room-catalog-routes",[],{AV_AUDIT_LIBRARY_ONLY:"1"});
for(const room of labSpaces)assert.ok(menus.includes(room.id+" four difficulty filters and complete catalog"));
const bilingual=await run("check-case-library",[]);
const navigation=JSON.parse(bilingual.trim().split(/\r?\n/).at(-1));
assert.equal(navigation.verifiedRooms,labSpaces.length);
assert.equal(navigation.casesInBothLanguages,ids.size);
const notes={
 programming:["[CPython 3.11、Clang 14、GDB（本地 Debian 镜像）](../integration/program-runner/Dockerfile)","两种源码路径的调试步数，随后为两个版本的标准输出。保留原沙箱的时间、内存与步数限制。"],
 circuits:["[CircuitVerse v1，c2e75f7，MIT](../public/professional/circuits/SOURCE.txt)","括号内为实测输入组合数。逐位点击真实画布，并按标签读取每个输出。状态转移课手动回填下一拍。"],
 database:["[PGlite 0.6.1，Apache-2.0](../node_modules/@electric-sql/pglite/package.json)；[PEV2 1.25.0，PostgreSQL License](../public/professional/database-plan/SOURCE.txt)","两个数字是 A、B 查询的结果。主站各打开两份实测执行计划，并用同版 PGlite 独立运行两份查询核对结果。单会话实验。"],
 learning:["[TensorFlow Playground，37634de，Apache-2.0](../public/professional/training-lab/SOURCE.txt)","三项依次是初始训练损失、单步后的训练损失、切换特征并重训后的测试损失。每课有 500 个带标签样本。数值用于核验交互，模型优劣须在同一划分、相同轮数下比较。"],
 graphics:["[Three.js r187、meshoptimizer 1.1，MIT](../public/professional/camera-lab/SOURCE.txt)","数字是两项参数变更后的实测三角形数。使用 WebGL2 和本地软件光栅化，同时比较画布截图。结果不用于推断硬件性能。"],
 git:["[Learn Git Branching，816ba62，MIT](../public/professional/git/SOURCE.txt)","执行原生关卡的命令，读取提交图变化和引擎 solved 标记；远端协作在本地模拟。"],
 events:["[RaftScope，5b0c10a，ISC](../public/professional/events/SOURCE.txt)","依次记录 S2 的角色、日志长度及请求回复。null 表示送达的是回复包。另作接收节点停机对照。课例从构造的在途 RPC 开始，后续由五节点原生状态机计算。"],
 compiler:["[Esprima，2571135，BSD-2-Clause；Monaco 0.20.0，MIT](../public/professional/parser-lab/SOURCE.txt)","依次是两次解析的可视节点数和编辑后的源码长度。验证节点选择、源码区间和编辑后的 ESTree。节点总数可相等，此时核对节点类型或内容。"],
 structures:["[Chalmers 可视化，f736b46，BSD（项目页及各源文件附许可）](../public/professional/structures/SOURCE.txt)","括号内为原生操作及动画步数。排序课还逐项核对有序数组。"],
 systems:["[CPU Scheduler，08ff2f8](../public/professional/systems/SOURCE.txt)；本站换页与连续内存引擎","CPU 课列出两种算法的平均周转、等待和响应。复查每个进程的服务时间守恒。内存课分别检查驻留集、分配地址及失败原因。CPU 原快照未附明确许可证，本轮沿用已接入的本机版本。"],
 networks:["[NetSim，6e1c6fe，GPL-3.0](../public/professional/networks/SOURCE.txt)","从主站操作虚拟端点。三项依次是仿真时间、节点数和探针捕获帧数。部分场景无预置探针，使用终端、邻居表或路由结果判定。时延配对课的两个数为修改前后 RTT（微秒）。"]
};
const out=["# 第二轮进阶与高级课例验收","",`主站 http://localhost:3000 的公开课例从 ${previous.size} 增至 ${ids.size}。本轮 ${results.size} 课全部通过各自的交互检查，11 个课例菜单及四档难度筛选均通过。`,"","| 模块 | 原有 | 新增进阶 | 新增高级 | 现有 |","|---|---:|---:|---:|---:|"];
for(const r of labSpaces){
 const all=labDirectory.filter(c=>c.space===r.id),items=fresh.filter(c=>c.space===r.id);
 const advanced=items.filter(c=>labCaseLevel(c.space,c.id)==="高级").length;
 out.push(`| ${r.name} | ${all.length-items.length} | ${items.length-advanced} | ${advanced} | ${all.length} |`);
}
out.push("",`浏览器逐一核对中英文课例链接，共 ${navigation.casesInBothLanguages} 条。另实测 ${navigation.liveKnowledgeRoundTrips} 条知识点与实验的往返路径。`);
out.push("","## 去重与范围","","与上一轮 317 条公开路由逐一核对。所有原 ID 仍在。新增标题、ID 及完整引擎启动路径均无碰撞。11 张模块封面内容散列互异，课例沿用文字索引。共用引擎的课程仍须通过不同源码、数据分布、命令目标、初始状态或判定任务来区分。","","人工复核时排除了已有的 OSPF 故障重路由和 TCP 拥塞控制场景。Chalmers 快照中的 MatrixMultiply.js 实际提供 LCS 控制与回调，未登记为矩阵链课程。可编程交换机未通过转发实测，未收录。资源调度本轮使用原生单核算法。","","修复了 CPU 课程启动时回落到默认进程的问题、B+ 树跨叶打印的标签定位，以及双子节点删除课初始缺少左孩子的问题。新训练数据通过原数据选择器进入反向传播。没有新增在线依赖。","");
for(const r of labSpaces){
 const [engine,description]=notes[r.id];
 out.push("## "+r.name,"",engine,"",description,"","| 课例 | 难度 | 运行记录 |","|---|---|---|");
 for(const c of fresh.filter(c=>c.space===r.id)){
  const evidence=results.get(c.id).replaceAll("|","\\|").replaceAll("\n"," ");
  out.push(`| [${c.title}](http://localhost:3000${c.route}) | ${labCaseLevel(c.space,c.id)} | ${evidence} |`);
 }
 out.push("");
}
out.push("复测命令为 `node scripts/accept-second-round.mjs`。使用已运行的主站、本地 Chrome 与原程序运行沙箱。");
await writeFile("docs/第二轮进阶课例验收.md",out.join("\n")+"\n");
console.log("PASS all",results.size,"courses and 11 library menus.");
