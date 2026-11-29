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
    res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"}).end(`<!doctype html><meta charset=utf-8><style>body{margin:0;background:#111}#hero{position:relative;width:1200px;height:700px;overflow:hidden}</style><div id=hero></div><script type=module>import {mountLiquid} from '/prototype/cinema/liquid.js';window.api=mountLiquid(document.querySelector('#hero'),['/prototype/assets/lab.webp','/prototype/assets/cover.webp','/prototype/assets/chip.webp']);window.ready=await api.ready;</script>`);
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
  "--headless", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-first-run", "--disable-default-apps", "--disable-extensions",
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
  const calls=new Map(), runtimeErrors=[];let id=0;
  socket.onmessage=e=>{
    const msg=JSON.parse(e.data), call=calls.get(msg.id);if(msg.method==='Runtime.exceptionThrown')runtimeErrors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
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
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable");
  await send("Network.setBlockedURLs",{urls:["https://*","http://tympanus.net/*","http://www.google-analytics.com/*"]});
  await send("Emulation.setDeviceMetricsOverride",{width:1200,height:800,mobile:false,deviceScaleFactor:1});
  const cases=[
    ["RevealSlideshow","index.html",".slide__img-wrap","clickRight"],
    ["LiquidDistortion","index.html","canvas","liquid"],
    ["3DCarousel","index.html",".carousel","scroll"],
    ["SeamTransitions","index.html","canvas","scroll"],
    ["ElasticGridScroll","index.html",".grid__column","scroll"],
    ["ScrollBasedLayoutAnimations","index.html",".gallery__item","scroll"],
    ["MotionTransitionEffect","index.html",".slide__image","next"],
  ];
  const output=[];
  for(const [repo,entry,selector,action] of process.argv.includes("--adapter-only")?[]:cases){
    runtimeErrors.length=0;await send("Page.navigate",{url:base+"/"+repo+"/"+entry}); await wait(2400);
    const inspect=()=>value(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});const c=n&&getComputedStyle(n);return {scroll:scrollY,loading:document.body.classList.contains('loading'),canvases:document.querySelectorAll('canvas').length,transform:c?.transform,opacity:c?.opacity,clip:c?.clipPath,active:document.querySelector('.slide--current')?.textContent?.trim().slice(0,90),triggers:window.ScrollTrigger?.getAll().length,body:document.body.scrollHeight};})()`);
    if(repo==="ScrollBasedLayoutAnimations"){
      await value("window.scrollTo(0, document.querySelector('.gallery').getBoundingClientRect().top+scrollY-180)");await wait(1800);
    }
    const before=await inspect(); await shot(repo+"-before");
    if(action==="liquid") await value("document.querySelector('[data-nav=next]').click()");
    else if(action==="next")await value("document.querySelector('.nav__button--next').click()");
    else if(action==="clickRight")await send('Input.dispatchMouseEvent',{type:'mousePressed',x:1150,y:450,button:'left',clickCount:1});
    if(action==="clickRight")await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:1150,y:450,button:'left',clickCount:1});
    if(action==="scroll") await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:700,y:650,deltaY:660,deltaX:0});
    await wait(300); const during=await inspect(); await shot(repo+"-during");
    await wait(2200); const after=await inspect(); await shot(repo+"-after");
    output.push({repo,before,during,after,runtimeErrors:[...runtimeErrors]}); console.log(repo,JSON.stringify(output.at(-1)));
    if(repo==="3DCarousel"){
      await value("document.querySelector('.scene__title').click()");await wait(2300);await shot('3DCarousel-preview');
      const preview=await value("[...document.querySelectorAll('.preview')].map(x=>({opacity:getComputedStyle(x).opacity,visibility:getComputedStyle(x).visibility})).filter(x=>x.visibility!=='hidden')");
      await value("document.querySelector('.preview__close').click()");await wait(2300);await shot('3DCarousel-return');
      output.at(-1).preview=preview;
    }
  }
  await send('Page.navigate',{url:base+'/probe.html'});await wait(2200);
  const initial=await value("({ready,mode:document.querySelector('#hero').dataset.liquid,index:document.querySelector('#hero').dataset.liquidIndex})");
  await shot('adapter-before');await value('api.go(1)');await wait(500);
  const middle=await value("({...document.querySelector('#hero').dataset})");await shot('adapter-during');await wait(1200);
  const end=await value("({...document.querySelector('#hero').dataset})");await shot('adapter-after');
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:900,y:350});await shot('adapter-pointer');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await value('api.go(2)');await wait(150);
  const reduced=await value("({...document.querySelector('#hero').dataset})");
  await value('api.dispose()');
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type.includes('webgl'))return null;return original.call(this,type,...args)};"});
  await send('Page.navigate',{url:base+'/probe.html'});await wait(1700);
  const fallback=await value("({ready,mode:document.querySelector('#hero').dataset.liquid,images:document.querySelectorAll('#hero img').length})");await shot('adapter-fallback');
  output.push({repo:'adapter',initial,middle,end,reduced,fallback});
  await writeFile(join(evidence,process.argv.includes('--adapter-only')?'adapter.json':'measurements.json'),JSON.stringify(output,null,2));
  assert.equal(fallback.mode,'static');assert.equal(initial.mode,'webgl');assert.equal(end.liquidIndex,'1');assert.equal(reduced.liquidIndex,'2');console.log('Adapter PASS',JSON.stringify(output.at(-1)));
}finally{ socket?.close();chrome.kill();server.close(); }
