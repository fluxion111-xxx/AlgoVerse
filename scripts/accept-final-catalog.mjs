import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readdir,readFile,writeFile} from "node:fs/promises";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

registerHooks({resolve(id,context,next){
 if(id.startsWith("@/"))return next(pathToFileURL(resolve("src",id.slice(2)+".ts")).href,context);
 if(id.startsWith(".")&&!/\.\w+$/.test(id))return next(id+".ts",context);
 return next(id,context);
}});
const {labSpaces}=await import("../src/lib/labSpaces.ts");
const {labDirectory:published}=await import("../src/lib/experimentCatalog.ts");
const labDirectory=published.filter(c=>!/(^cap-|-cap-)/.test(c.id));
const {labCaseLevel}=await import("../src/lib/experiments/labCaseLevel.ts");
const {nativeLessons}=await import("../src/app/experiments/professional.ts");
const {nativeCaseLibrary}=await import("../src/lib/experiments/nativeCaseLibrary.ts");
const level=c=>labCaseLevel(c.space,c.id,c.topics[0]?.topic.teaching?.difficulty??c.topics[0]?.topic.difficulty);
const old=new Map(),native=new Map(nativeCaseLibrary.map(c=>[c.id,c]));
for(const name of ["实验引擎复用逐课审计","第二轮进阶课例验收"]){
 const report=await readFile("docs/"+name+".md","utf8");
 for(const m of report.matchAll(/^\| \[([^\]]+)\]\(http:\/\/localhost:3000(\/experiments\/room\/[^/]+\/([a-z0-9-]+))\)/gm))old.set(m[3],{title:m[1],route:m[2]});
}
assert.equal(old.size,482);
const all=new Map(labDirectory.map(c=>[c.id,c]));assert.equal(all.size,labDirectory.length);
for(const [id,baseline] of old){assert.equal(all.get(id)?.title,baseline.title,id);assert.equal(all.get(id)?.route,baseline.route,id);}
const fresh=labDirectory.filter(c=>!old.has(c.id)),norm=s=>s.normalize("NFKC").toLowerCase().replace(/[\s。，、！!.,-]/g,"");
function repeated(items, key){
 const groups=new Map();for(const c of items){const value=key(c);if(!value)continue;const ids=groups.get(value)??[];ids.push(c.id);groups.set(value,ids);}return [...groups.values()].filter(ids=>ids.length>1);
}
const repeats={title:repeated(labDirectory,c=>norm(c.title)),goal:repeated(labDirectory,c=>c.description && norm(c.description)),launch:repeated(labDirectory,c=>nativeLessons[c.id]?.path)};
const titles=new Set(labDirectory.filter(c=>old.has(c.id)).map(c=>norm(c.title)));
const goals=new Set(labDirectory.filter(c=>old.has(c.id)&&c.description).map(c=>norm(c.description)));
const starts=new Set(labDirectory.filter(c=>old.has(c.id)).map(c=>nativeLessons[c.id]?.path).filter(Boolean));
for(const c of fresh){
 const config=native.get(c.id);assert.ok(config && config.steps.length>=2,c.id);assert.ok(["高级","进阶"].includes(level(c)),c.id);
 for(const [set,value] of [[titles,norm(c.title)],[goals,norm(config.description)],[starts,config.path]]){
  if(value){assert.ok(!set.has(value),"duplicate "+c.id+" "+value);set.add(value);}
 }
}
const covers=new Set();
for(const {cover} of labSpaces){const p=cover.startsWith("/cinema-assets/")?resolve("prototype-v2/dist",cover.slice(15)):resolve("public",cover.slice(1));const hash=createHash("sha256").update(await readFile(p)).digest("hex");assert.ok(!covers.has(hash));covers.add(hash);}
const base=".algoverse-dev/final-course-audit";
const operational={},routes={},misc={};
for(const name of await readdir(base)){
 if(!name.endsWith(".json"))continue;
 const data=JSON.parse(await readFile(base+"/"+name,"utf8"));
 if(name.startsWith("verify-final-"))Object.assign(operational,data);
 else if(name.startsWith("check-room-catalog-routes"))Object.assign(routes,data);
 else misc[name.slice(0,-5)]=data;
}
const groups={};
for(const group of ["original","second"]){groups[group]=[];let files=[];try{files=await readdir(base+"/regression-"+group);}catch{}
 for(const name of files.filter(n=>n.endsWith(".json")))groups[group].push(JSON.parse(await readFile(base+"/regression-"+group+"/"+name,"utf8")));
}
const allLevels=["入门","基础","进阶","高级"],checkCount=(xs,p)=>xs.filter(p).length;
const roomRows=labSpaces.map(r=>{
 const cases=labDirectory.filter(c=>c.space===r.id),added=cases.filter(c=>!old.has(c.id));
 return {room:r.name,space:r.id,previous:cases.length-added.length,published:cases.length,measured:checkCount(added,c=>c.id in operational),routes:checkCount(cases,c=>c.id in routes),levels:allLevels.map(l=>checkCount(cases,c=>level(c)===l)),addedLevels:allLevels.slice(2).map(l=>checkCount(added,c=>level(c)===l))};
});
const nPassed=fresh.filter(c=>c.id in operational).length, nRoutes=labDirectory.filter(c=>c.id in routes).length;
const frames=misc["check-render-frames"]??{};
const visualCases=labDirectory.filter(c=>c.space==="graphics");
const frameHashes=Object.values(frames).map(value=>value.split(" ")[0]);
const status={rooms:roomRows,newChecks:nPassed,routes:nRoutes,originalTitles:old.size,covers:covers.size,repeats,uniqueRenderFrames:new Set(frameHashes).size,regression:Object.fromEntries(Object.entries(groups).map(([k,r])=>[k,r.map(x=>[x.suite,x.code,x.explicit.length])]))};
console.log(JSON.stringify(status));
if(process.argv.includes("--verify") || process.argv.includes("--report")){
 assert.equal(nPassed,fresh.length,"Missing live comparison for a new course");
 assert.equal(nRoutes,all.size,"Missing live route");
 for(const ids of Object.values(repeats)) assert.deepEqual(ids,[]);
 for(const [group,expected] of [["original",317],["second",165]]){
   assert.equal(groups[group].reduce((sum,s)=>sum+s.assigned,0),expected,"Incomplete regression group "+group);
   for(const suite of groups[group])assert.equal(suite.code,0,suite.suite);
 }
 for(const [test,count] of [["check-case-library",11],["check-workbench-navigation",11],["check-free-practice",11],["check-free-practice-themes",6]])
   assert.equal(Object.keys(misc[test]??{}).length,count,test);
 assert.deepEqual(Object.keys(frames).sort(),visualCases.map(c=>c.id).sort(),"Missing default frame");
 assert.equal(new Set(frameHashes).size,visualCases.length,"Duplicate default frame");
}
if(!process.argv.includes("--report"))process.exit(0);
const sources={
 programming:"[CPython 3.11.2（PSF）](https://github.com/python/cpython/tree/3.11)、[Clang 14.0.6（Apache-2.0 WITH LLVM-exception）](https://github.com/llvm/llvm-project/tree/release/14.x)、[GDB 13.1（GPLv3+）](https://sourceware.org/gdb/)。镜像版本和包来源见[本地构建文件](../integration/program-runner/Dockerfile)。",
 circuits:"[CircuitVerse v1，c2e75f7，MIT](https://github.com/CircuitVerse/cv-frontend-vue/tree/c2e75f757107206178b13a52160cc0e305dcf64e)。原生门、D 触发器与画布执行全部电路，时序工程使用快照自带的 ELK 布线。",
 database:"[PGlite 0.6.1，Apache-2.0](https://github.com/electric-sql/pglite) 执行 PostgreSQL 查询。[PEV2 1.25.0，PostgreSQL License](https://github.com/dalibo/pev2/tree/v1.25.0) 展示真实计划。",
 learning:"[TensorFlow Playground，37634de，Apache-2.0](https://github.com/tensorflow/playground/tree/37634de552d8771a9df7c12645a6f6b012a2b103)。17 种回归数据进入原生前向传播、反向传播、损失曲线和响应面。",
 graphics:"[Three.js r187，MIT](https://github.com/mrdoob/three.js/tree/r187/examples/jsm)。使用原生 EffectComposer、ShaderPass、RenderPixelatedPass 和 AfterimagePass。",
 git:"[isomorphic-git 1.44.20，MIT](https://github.com/isomorphic-git/isomorphic-git)、[memfs 4.80.1，Apache-2.0](https://github.com/streamich/memfs)。本轮针对真实文件、索引、提交对象与合并。已有分支图课程沿用 [Learn Git Branching，816ba62，MIT](https://github.com/pcottle/learnGitBranching/tree/816ba628bab481b3f73c5c3b28aaf44575ed445a)。",
 events:"[RaftScope，5b0c10a，ISC](https://github.com/ongardie/raftscope/tree/5b0c10ab51f873721895e7470b49e04c94bf826f) 执行 8 组复制协议场景。10 组向量时钟实验复用[本站已有的离散事件计算](../src/lib/studios/events.ts)。",
 compiler:"[Esprima，2571135，BSD-2-Clause](https://github.com/jquery/esprima/tree/2571135c204f2d712b6bebbddebe6494e6ae8137)、[Monaco 0.20.0，MIT](https://github.com/microsoft/monaco-editor/tree/v0.20.0)。在 ESTree 上使用已有控制流和静态调用位置视图。",
 structures:"[Chalmers Data Structure Visualizations，f736b46，BSD-3-Clause](https://github.com/chalmersgu-data-structure-courses/visualization/tree/f736b46351d6184e2e93d6f54f6d01fb28b9f3ad)。两张教学图进入相同的 BFS、Prim、Dijkstra 或 Floyd 原生动画。",
 systems:"[CPU Scheduler，08ff2f8](https://github.com/lakshan-mendis/cpu-scheduler-simulator/tree/08ff2f8dcc8f75e3dea9f8de446dcef49ede7307)。快照缺少明确的再分发许可证。沿用本地甘特图、编辑器和统计函数。EDF、LLF、HRRN、反馈队列、步幅和老化策略由[本站课例扩展](../public/professional/final-scheduling.js)实现。",
 networks:"[NetSim，6e1c6fe，GPL-3.0](https://github.com/ShowMeTheStack/netsim/tree/6e1c6fef036a0b4cca865e5511f43e6a1749919d)。使用原拓扑构造器、端点终端、协议栈和捕获器。教学配置在[会话脚本](../public/professional/networks/final-sessions.js)中。"
};
const methods={programming:"两次真实运行的追踪步数和标准输出",circuits:"原生触发器数和手拨输入后的输出序列",database:"两组 PostgreSQL 查询结果，并在主站打开执行计划",learning:"样本数、原始损失、单步训练损失和更改特征后的测试损失",graphics:"启用效果的渲染通道数，另检查旁路与参数修改后的画布像素",git:"真实仓库内两套操作的对象读数和提交数",events:"消息送达后的任期、复制进度，或比较节点时的向量时间",compiler:"改写源码前后的实际图节点数，同时核对图内容变化和选中源码",structures:"两张输入图的最短距离、生成树权重或可达点数",systems:"两次工作负载的逐任务完成时刻，并核对服务时间、等待和响应",networks:"两次实验的报文字段、链路、时间差或载荷字节数"};
const text=["# 最后一轮课例扩充与全量验收","","基线为前两次报告中的 482 条公开课例。自由工作台与自主探究入口单列。主站入口为 [localhost:3000](http://localhost:3000/experiments)。","",
 "## 规模与难度","","| 模块 | 原有 | 当前目录 | 新增实测通过 | 新增进阶 / 高级 | 入门 | 基础 | 进阶 | 高级 | 主站挂载 |","|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|"];
for(const r of roomRows)text.push("| "+[r.room,r.previous,r.published,r.measured,r.addedLevels.join(" / "),...r.levels,r.routes+" / "+r.published].join(" | ")+" |");
const sum=p=>roomRows.reduce((a,r)=>a+p(r),0);
text.push("| **合计** | "+[old.size,all.size,nPassed,[0,1].map(i=>sum(r=>r.addedLevels[i])).join(" / "),...allLevels.map((_,i)=>sum(r=>r.levels[i])),nRoutes+" / "+all.size].join(" | ")+" |","","## 重复、题意与场景","","482 条原路由逐项比对旧报告，标题和路由均一致。新增条目的规范化中文标题、教学说明以及带配置的原生启动路径均通过查重。共用视图的课例进一步按实际源码、操作、拓扑、状态或数据分布验收。","",
 "全目录相同中文标题 "+repeats.title.length+" 组，相同教学说明 "+repeats.goal.length+" 组，相同原生启动 URL "+repeats.launch.length+" 组。"+Object.entries(repeats).filter(([,v])=>v.length).map(([k,v])=>k+" · "+v.map(ids=>ids.join(" / ")).join("、")).join("。"),"",
 "课例入口还逐项核对了中英文标题与主站路由。11 个模块分别遍历入门、基础、进阶、高级四档筛选，核对每档显示的完整 ID 集合。","",
 "11 张模块封面的 SHA-256 各异。课例列表沿用文字索引。固定浏览器视口，将 "+Object.keys(frames).length+" 个渲染画布的默认帧缩放到 64 × 40 后比较 RGB 像素，共 "+new Set(frameHashes).size+" 个不同的散列值。7 个新增渲染课例分别使用不同几何体和后处理通道。网络课程有意复用同一局域网或双路由拓扑，便于控制变量，区分任务的依据是捕获字段及可复现的协议结果。","",
 "## 验收中修正的内容","","- 时序电路改用内置 ELK 生成布线。D 触发器的时钟、数据和反馈分开后，重新用主站画布手拨输入，验证了同步器的两拍延迟和寄存器组的片选。","- Chalmers 的 Floyd 实现跳过对角项。回路课改为读取两个方向的距离后求和，断开回程后再次检查可达性。","- 根据 NetSim 实际拓扑校正 HTTP 和 TCP 实验的端点。HEAD 与 GET 的实测正文字节分别为 0 和 34。终端命令发送的换行符也计入 TCP 确认边界。","- 旧版梯度下降回归脚本仍在查找已迁移的视图。现在通过实际的 TensorFlow Playground 按钮核对学习率、训练轮数和损失。","","## 页面加载性能","");
const ms=Object.values(routes).map(s=>{try{return JSON.parse(s).mountMs;}catch{return NaN;}}).filter(Number.isFinite).sort((a,b)=>a-b);
if(ms.length)text.push("本机 Chrome 开启新页面至指定引擎挂载，共 "+ms.length+" 个样本。中位数 "+(ms[Math.floor(ms.length*.5)]/1000).toFixed(2)+" 秒，P95 "+(ms[Math.ceil(ms.length*.95)-1]/1000).toFixed(2)+" 秒，最大值 "+(ms.at(-1)/1000).toFixed(2)+" 秒。读数来自 Next 开发模式，同机有其他回归任务，包含按需编译和 CPU/GPU 竞争。");
if(misc["serial-circuit-latency"])for(const [id,ms] of Object.entries(misc["serial-circuit-latency"])){
 const c=all.get(id);
 text.push("","单独重新打开["+c.title+"](http://localhost:3000"+c.route+")，引擎挂载耗时 "+(ms/1000).toFixed(2)+" 秒。");
}
text.push("","## 原有课例、切换与保存","","主站挂载与难度筛选由 [目录回归](../scripts/check-room-catalog-routes.mjs) 负责。逐项基线可查[首批课例审计](./实验引擎复用逐课审计.md)和[上一轮运行记录](./第二轮进阶课例验收.md)。下表单列旧版专项脚本的运行状态。部分早期脚本按整组断言，不逐条打印通过标记。","");
for(const [group,label] of [["original","首批 317 个"],["second","上一轮 165 个"]]){const r=groups[group],bad=r.filter(v=>v.code!==0);text.push("- "+label+"课例对应 "+r.length+" 组已执行专项脚本，"+(r.length-bad.length)+" 组退出成功。"+(bad.length?"未通过的脚本为 "+bad.map(v=>v.suite).join("、")+"。":""));}
text.push("","| 旧课例专项 | 基线 | 对应课例 | 脚本结果 |","|---|---|---:|---|");
for(const [group,label] of [["original","首批"],["second","上一轮"]]){
 for(const s of groups[group].sort((a,b)=>a.suite.localeCompare(b.suite))){
   text.push("| ["+s.suite+"](../scripts/"+s.suite+".mjs) | "+label+" | "+s.assigned+" | "+(s.code===0?"通过":"待复核")+" |");
 }
}
const nav=misc["check-workbench-navigation"]??{},files=misc["check-free-practice"]??{},themes=misc["check-free-practice-themes"]??{},links=misc["check-case-library"]??{};
text.push("","旧程序课的运行方式沿用原标注。例如[跟踪闭包读写](http://localhost:3000/experiments/room/programming/code-lexical-scope)展示真实执行记录的回放。本轮新增的 15 条程序课均在本地容器重新执行了两组源码或输入。");
text.push("","- 双语课例索引与搜索通过 "+Object.keys(links).length+" / 11 个模块。","- 课程切换、浏览器前进后退、返回工作台、保留引擎实例与助教草稿通过 "+Object.keys(nav).length+" / 11 个模块。","- 自定义操作、存盘与恢复通过 "+Object.keys(files).length+" / 11 个模块。六个自主探究模块的主题与助教观察通过 "+Object.keys(themes).length+" / 6 个模块。");
text.push("","## 新增实验、引擎与实测","","下面的每条链接均指向主站。运行记录来自独立浏览器进程。");
for(const room of labSpaces){text.push("","### "+room.name,"",sources[room.id],"","读数为"+methods[room.id]+"。","","| 课例 | 难度 | 观察任务 | 运行记录 |","|---|---|---|---|");for(const c of fresh.filter(c=>c.space===room.id)){const measured=operational[c.id];text.push("| ["+c.title+"](http://localhost:3000"+c.route+") | "+level(c)+" | "+native.get(c.id).description.replaceAll("|","\\|")+" | "+(measured??"尚未通过").replaceAll("|","\\|").replaceAll("\n"," ")+" |");}}
text.push("","## 引擎边界","","- 模型训练使用合成回归样本。随机初始化和重新采样会改变损失读数。图形课需 WebGL2，浏览器回归使用软件图形后端。","- 源码课分析 Esprima 支持的 JavaScript。调用图保留源码级调用位置，动态分派和隐式异常依赖运行时。","- 时钟、Raft、调度、网络和数字电路均属仿真。调度按单核整数时间片计算。EDF、LLF 用到达加相对截止，不生成周期任务。","- 程序运行继续使用现有容器的超时、内存和追踪限制。Git 课例在独立内存仓库中执行。AI 助教回归使用本地测试处理器。","- CPU Scheduler 的上游许可仍待确认。其他版本及来源详见模块条目。","","专项运行可用 `node scripts/final-measure.mjs verify-final-networks` 复测网络组。其余新增分组见 `scripts/verify-final-*.mjs`。旧课例分组命令为 `node scripts/verify-final-regression.mjs original` 和 `node scripts/verify-final-regression.mjs second`。","","汇总命令为 `node scripts/accept-final-catalog.mjs`。生成报告时加 `--report`。运行轨迹及原始回归日志位于本机 `.algoverse-dev/final-course-audit/`。");
await writeFile("docs/最终扩充与全量验收.md",text.join("\n")+"\n");
