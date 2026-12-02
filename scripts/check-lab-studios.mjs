// Exercise the actual localhost UI through Chrome's DevTools protocol.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const home = "http://localhost:3000";
const profile = await mkdtemp(join(tmpdir(),"algoverse-studios-"));
const bin = process.env.CHROME_BIN || (process.platform==="win32"?"C:/Program Files/Google/Chrome/Application/chrome.exe":"google-chrome");
const chrome=spawn(bin,["--headless=new","--disable-extensions","--disable-background-networking","--no-first-run","--no-default-browser-check",
  "--disable-renderer-backgrounding","--disable-background-timer-throttling","--remote-debugging-port=0","--remote-debugging-address=127.0.0.1",
  "--window-size=1300,1000","--user-data-dir="+profile,"about:blank"],{stdio:"ignore",windowsHide:true});
const closed=new Promise(resolve=>chrome.once("exit",resolve));
let socket,evaluate;
async function until(get,label,timeout=50000) {
  const end=Date.now()+timeout;
  while(Date.now()<end) {
    try {const v=await get();if(v) return v;} catch(e) {if(chrome.exitCode!=null) throw e;}
    await delay(150);
  }
  const details=await evaluate?.("location.pathname+' '+document.body.innerText.slice(-950)").catch(()=>"");
  throw Error("等待超时 · "+label+" · "+(details||""));
}
try {
  const active=await until(()=>readFile(join(profile,"DevToolsActivePort"),"utf8"),"Chrome 启动",20000);
  const targets=await (await fetch("http://127.0.0.1:"+active.split(/\r?\n/)[0]+"/json/list")).json();
  socket=new WebSocket(targets.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((res,rej)=>{socket.onopen=res;socket.onerror=rej;});
  const pending=new Map();let seq=0;
  socket.onmessage=({data})=>{
    const packet=JSON.parse(data),reply=pending.get(packet.id);
    if(!reply) return;
    pending.delete(packet.id);
    if(packet.error) reply.reject(Error(packet.error.message)); else reply.resolve(packet.result);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));
  });
  evaluate=async expression=>{
    const response=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description ||response.exceptionDetails.text);
    return response.result.value;
  };
  const expr=selector=>"document.querySelector("+JSON.stringify(selector)+")";
  const has=selector=>until(()=>evaluate("!!"+expr(selector)),selector);
  async function open(id,selector,runId="") {
    const url=home+"/experiments/lab/"+id+(runId?"?runId="+runId:"");
    await send("Page.navigate",{url});
    await until(()=>evaluate("location.href==="+JSON.stringify(url)+" && document.readyState==='complete'"),url);
    await has(selector);
  }
  async function button(label) {
    const node="[...document.querySelectorAll('button')].find(b=>!b.disabled && b.textContent.trim()==="+JSON.stringify(label)+")";
    await until(()=>evaluate("!!"+node),label);
    await evaluate("("+node+").click()");
  }
  async function change(selector,value) {
    await evaluate("(()=>{const el="+expr(selector)+";Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,"+
      JSON.stringify(value)+");el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));})()");
  }
  const value=selector=>evaluate(expr(selector)+".value");
  const evidence=(label,expected)=>until(()=>evaluate("[...document.querySelectorAll('tr')].some(r=>r.querySelector('th')?.textContent==="+
    JSON.stringify(label)+" && r.lastElementChild?.textContent==="+JSON.stringify(String(expected))+")"),label+"="+expected);
  const words=phrase=>until(()=>evaluate("document.body.innerText.includes("+JSON.stringify(phrase)+")"),phrase);
  async function save() {
    await button("保存本轮");
    return until(()=>evaluate("new URL(location.href).searchParams.get('runId')"),"保存后的运行编号");
  }
  await send("Page.enable");
  const only=process.argv.find(arg=>arg.startsWith("--only="))?.slice(7);
  const phase=name=>!only || only===name;
  if(phase("database")){
  const sql='textarea[aria-label="SQL 编辑器"]';
  await open("postgres-query-plan",sql);
  await button("运行查询");
  await words("Seq Scan");
  await button("加上桶索引");await button("运行查询");await words("orders_bucket_idx");await words("上一轮");
  await evidence("返回行数",36);
  const savedSql=await value(sql),pg=await save();
  await open("postgres-query-plan",sql,pg);assert.equal(await value(sql),savedSql);
  await open("sql-null-workshop",sql);
  await change(sql,"SELECT COUNT(*) AS n FROM orders WHERE discount IS NULL;");await button("运行查询");await words("2400");
  console.log("通过 · SQL 编辑、真实查询计划、索引对照、NULL 筛选、源文回放");
  }
  if(phase("circuits")){
  const board='svg[aria-label="可拖动电路图"]',raw='textarea[aria-label="电路 JSON"]';
  await open("digital-mux",board);await button("运行电路");await evidence("真值表匹配","8/8");
  await change('[aria-label="连线起点"]',"b");await change('[aria-label="连线终点"]',"l/0");await button("接线");
  await button("运行电路");await evidence("真值表匹配","6/8");
  const current=JSON.parse(await value(raw));
  assert.ok(current.wires.some(([a,b,p])=>a==="b"&&b==="l"&&p===0));
  const group='g[aria-label="选择 l 与门"]';
  await evaluate(expr(group)+".scrollIntoView({behavior:'instant',block:'center'})");
  const {x,y}=await evaluate("(()=>{const r="+expr(group)+".getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()");
  assert.ok(await evaluate("!!document.elementFromPoint("+x+","+y+")?.closest("+JSON.stringify(group)+")"),"门位于鼠标下方");
  await send("Input.dispatchMouseEvent",{type:"mousePressed",x,y,button:"left",buttons:1,clickCount:1});
  await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:x+45,y:y+20,buttons:1});
  await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:x+45,y:y+20,button:"left",clickCount:1});
  await until(async()=>JSON.parse(await value(raw)).nodes.find(n=>n.id==="l").x!==current.nodes.find(n=>n.id==="l").x,"拖动门位置");
  await button("a 1");await button("运行电路");await evidence("真值表匹配","6/8");
  const savedNet=await value(raw),mux=await save();
  await open("digital-mux",board,mux);assert.equal(await value(raw),savedNet);
  await change('[aria-label="连线终点"]',"l/0");await button("断开");await button("运行电路");await words("请接好 l 的输入端");
  console.log("通过 · 数字电路改线、拖拽、输入、全真值表、断线反馈、源文回放");
  }
  if(phase("programming")){
  const program='textarea[aria-label="程序源码"]';
  await open("code-loop-invariant",program);
  await button("单步执行");await words("下一行");await button("运行到结束");await evidence("结果 result",15);
  await change(program,(await value(program)).replace("limit = 5","limit = 7"));
  await button("运行到结束");await evidence("结果 result",28);await has('input[aria-label="回看执行轨迹"]');
  const js=await save();await open("code-loop-invariant",program,js);assert.ok((await value(program)).includes("limit = 7"));
  console.log("通过 · 程序单步、变量追踪、修改循环上界、源文回放");
  }
  if(phase("learning")){
  const samples='textarea[aria-label="训练数据"]';
  await open("train-fit-residual",samples);await button("训练并预测");await evidence("斜率",2);await evidence("预测值",13);
  const data=JSON.parse(await value(samples));data.predictAt=8;await change(samples,JSON.stringify(data));
  await button("训练并预测");await evidence("预测值",17);
  await button("学习曲线");await has('svg[aria-label="训练误差与固定留出误差"]');
  const fit=await save();await open("train-fit-residual",samples,fit);assert.equal(JSON.parse(await value(samples)).predictAt,8);
  console.log("通过 · 训练与预测、修改样本配置、留出误差曲线、源文回放");
  }
} finally {
  socket?.close();chrome.kill();await Promise.race([closed,delay(1500)]);
  if(dirname(resolve(profile))===resolve(tmpdir())) await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
