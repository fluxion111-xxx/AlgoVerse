// Run with four checked-out demo folders under the directory given on the CLI.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = resolve(process.argv[2]);
const evidence = join(dirname(fileURLToPath(import.meta.url)), "observations");
const prototype=resolve(evidence,"../../../dist");
await mkdir(evidence, { recursive: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const types = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".jpg":"image/jpeg", ".png":"image/png", ".webp":"image/webp", ".svg":"image/svg+xml" };
const server = createServer(async (req, res) => {
  const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(pathname==="/probe.html"){
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><style>*{box-sizing:border-box}body{margin:0;background:#161616;color:#eee}header{height:45vh}figure{margin:0 auto;width:80%}img{width:100%;height:50vh;object-fit:cover}footer{height:80vh}</style><header></header><main><section data-gallery-sticky><figure data-gallery-motion><a data-gallery-link href="#detail"><img data-gallery-image src="/prototype/assets/lab.webp"><span data-gallery-caption>Semiconductor laboratory</span></a></figure></section></main><footer></footer><script type=module>import {mountGalleryMotion} from '/prototype/gallery-motion.js';const root=document.querySelector('main');let dispose=mountGalleryMotion(root);window.addEventListener('hashchange',()=>{document.startViewTransition(()=>{dispose();root.innerHTML='<img data-gallery-detail-image src="/prototype/assets/lab.webp"><h1 data-gallery-detail-caption>Laboratory</h1>';dispose=mountGalleryMotion(root);});});</script>`);
    return;
  }
  const own=pathname.startsWith("/prototype/");
  const dir=own?prototype:root;
  const target=resolve(dir,"."+(own?pathname.slice("/prototype".length):pathname));
  if (!target.startsWith(dir + sep) || !types[extname(target)]) { res.writeHead(404).end(); return; }
  try { const data = await readFile(target); res.writeHead(200, {"Content-Type":types[extname(target)]}).end(data); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
const profile = await mkdtemp(join(tmpdir(),"algoverse-motion-study-"));
const chrome = spawn(process.env.CHROME_EXE || "C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless", "--disable-gpu", "--no-first-run", "--disable-default-apps", "--disable-extensions",
  "--disable-background-networking", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1", "about:blank"
], { windowsHide:true,stdio:"ignore" });
let socket;
try {
  let debuggerPort;
  for (let i=0;i<100&&!debuggerPort;i++) {
    try { debuggerPort=(await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]; }
    catch { await wait(100); }
  }
  assert.ok(debuggerPort,"Chrome remote debugging");
  const tabs=await (await fetch("http://127.0.0.1:"+debuggerPort+"/json/list")).json();
  socket=new WebSocket(tabs.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  const calls=new Map();let id=0;
  socket.onmessage=e=>{
    const msg=JSON.parse(e.data), call=calls.get(msg.id);
    if(!call)return;
    calls.delete(msg.id);
    msg.error?call.reject(Error(msg.error.message)):call.resolve(msg.result);
  };
  function send(method,params={}) {
    const n=++id;
    return new Promise((resolve,reject)=>{calls.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));});
  }
  async function value(expression) {
    const result=await send("Runtime.evaluate",{expression,returnByValue:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
    return result.result.value;
  }
  async function shot(name) {
    const {data}=await send("Page.captureScreenshot",{format:"jpeg",quality:67});
    await writeFile(join(evidence,name+".jpg"),Buffer.from(data,"base64"));
  }
  await send("Network.enable");
  await send("Network.setBlockedURLs",{urls:["https://*","http://tympanus.net/*","http://www.google-analytics.com/*"]});
  await send("Emulation.setDeviceMetricsOverride",{width:1200,height:800,mobile:false,deviceScaleFactor:1});
  const cases=[
    ["ScrollAnimationsGrid","index.html",".grid__item-img"],
    ["ScrollBasedLayoutAnimations","index.html",".gallery__item"],
    ["ImageToContent","dist/index.html",".preview__img"],
    ["SmoothScrollingImageEffects","index.html",".content__item-img"],
  ];
  const output=[];
  for(const [repo,entry,selector] of process.argv.includes("--adapter-only") ? [] : cases) {
    await send("Page.navigate",{url:base+"/"+repo+"/"+entry});
    for(let i=0;i<100;i++){
      if(await value("location.pathname.includes("+JSON.stringify(repo)+") && document.readyState==='complete' && !!document.querySelector("+JSON.stringify(selector)+") && !document.body.classList.contains('loading')"))break;
      await wait(120);
    }
    await wait(400);
    const snapshot=async()=>await value(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});const b=el.getBoundingClientRect();return {scroll:Math.round(scrollY),transform:getComputedStyle(el).transform,x:Math.round(b.x),y:Math.round(b.y),width:Math.round(b.width),height:Math.round(b.height),contentOpen:!!document.querySelector('.content--current'),pinSpacers:document.querySelectorAll('.pin-spacer').length,activeScrollTriggers:window.ScrollTrigger?.getAll().length||0,loading:document.body.classList.contains('loading')}})()`);
    assert.ok(await value("!!document.querySelector("+JSON.stringify(selector)+")"),JSON.stringify(await value("({url:location.href,title:document.title,text:document.body?.innerText.slice(0,100)})")));
    const before=await snapshot();
    await shot(repo+"-before");
    if(repo==="ImageToContent") {
      await value("document.querySelector('.preview__img-wrap').click()");
      await wait(1900);
    } else {
      let target=Math.max(630,before.y+before.height*.48);
      if(repo==="ScrollBasedLayoutAnimations") {
        const targetY=await value("ScrollTrigger.getAll().find(x=>x.pin)?.start || 1200");
        target=targetY+1000;
      }
      await send("Input.dispatchMouseEvent",{type:"mouseWheel",x:680,y:570,deltaX:0,deltaY:Math.round(target)});
      await wait(1700);
    }
    const after=await snapshot();
    await shot(repo+"-after");
    const record={repo,before,after};
    if(repo==="ImageToContent"){
      await value("document.querySelector('.action--back').click()");await wait(1900);
      record.returnedToPreview=!(await snapshot()).contentOpen;
    }
    output.push(record);
    await writeFile(join(evidence,"measurements.json"),JSON.stringify(output,null,2)+"\n");
    console.log(JSON.stringify(record));
  }
  await send("Page.navigate",{url:base+"/probe.html"});
  await wait(1100);
  const photoState=()=>value(`(()=>{const i=document.querySelector('[data-gallery-image]'),p=document.querySelector('[data-gallery-motion]');return {transform:getComputedStyle(i).transform,mask:getComputedStyle(i).clipPath,position:getComputedStyle(p).position,overflow:document.documentElement.scrollWidth-innerWidth,scroll:scrollY}})()`);
  const initial=await photoState();
  await send("Input.dispatchMouseEvent",{type:"mouseWheel",x:650,y:550,deltaX:0,deltaY:475});await wait(700);
  const moved=await photoState();
  assert.notEqual(initial.transform,moved.transform,"scroll drives photo transform");
  assert.equal(moved.position,"sticky");
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]}); await wait(250);
  const reduced=await photoState();
  assert.equal(reduced.transform,"none","reduced motion cancels animation");
  await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:false,deviceScaleFactor:1});
  await send("Emulation.setEmulatedMedia",{features:[]}); await wait(450);
  const mobile=await photoState();
  assert.ok(mobile.overflow<=0,"no horizontal overflow");assert.notEqual(mobile.position,"sticky");
  await value("document.querySelector('[data-gallery-link]').click()");await wait(1000);
  const detailName=await value("getComputedStyle(document.querySelector('[data-gallery-detail-image]')).viewTransitionName");
  assert.equal(detailName,"resource-photograph");
  const probe={initial,moved,reduced,mobile,detailName};
  await writeFile(join(evidence,"adapter.json"),JSON.stringify(probe,null,2)+"\n");console.log(JSON.stringify(probe));
} finally {
  socket?.close();chrome.kill();server.closeAllConnections();server.close();
}
