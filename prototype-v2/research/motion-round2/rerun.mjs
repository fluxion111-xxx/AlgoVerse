import { spawn, execFileSync } from "node:child_process";
import {
  mkdtemp,
  readFile,
  readdir,
  mkdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { join, resolve, dirname, basename } from "node:path";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const outDir = fileURLToPath(new URL("./", import.meta.url));
const profile = await mkdtemp(join(tmpdir(), "algoverse-prototype-qa-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = spawn(
  process.env.CHROME_EXE ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  [
    "--headless",
    "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--disable-background-networking",
    "--disable-extensions",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
let sock, connection, server;
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await wait(150);
    try {
      port = (
        await readFile(join(profile, "DevToolsActivePort"), "utf8")
      ).split("\n")[0];
    } catch {}
  }
  if (!port) throw Error("Isolated browser did not start");
  const target = (
    await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  ).find((x) => x.type === "page");
  sock = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    sock.onopen = res;
    sock.onerror = rej;
  });
  let seq = 0;
  const pending = new Map(),
    errors = [];
  sock.onmessage = (e) => {
    const v = JSON.parse(e.data);
    if (v.method === "Runtime.exceptionThrown")
      errors.push(
        v.params.exceptionDetails.exception?.description ||
          v.params.exceptionDetails.text,
      );
    if (!pending.has(v.id)) return;
    const [done, fail] = pending.get(v.id);
    pending.delete(v.id);
    v.error ? fail(Error(v.error.message)) : done(v.result);
  };
  function send(method, params = {}) {
    const id = ++seq;
    return new Promise((res, rej) => {
      pending.set(id, [res, rej]);
      sock.send(JSON.stringify({ id, method, params }));
    });
  }
  connection = send;
  const val = async (expression) => {
    const v = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (v.exceptionDetails)
      throw Error(
        v.exceptionDetails.exception?.description || v.exceptionDetails.text,
      );
    return v.result.value;
  };
  const click = (selector) =>
    val(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function until(expr) {
    for (let i = 0; i < 90; i++) {
      if (await val(expr)) return;
      await wait(100);
    }
    throw Error("Timed out: " + expr);
  }
  async function go(path) {
    await send("Page.navigate", { url: base + path });
    await wait(650);
    await until(
      'document.readyState==="complete" && document.querySelector("#content")?.children.length>0',
    );
  }
  async function size(width, height, mobile) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
  }
  async function screenshot(name) {
    await wait(800);
    const r = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(join(outDir, name), Buffer.from(r.data, "base64"));
  }


  await send("Runtime.enable"); await send("Page.enable"); await send("Network.enable"); await size(1200,800,false);
  await send("Network.setBlockedURLs",{urls:["https://*","http://tympanus.net/*","http://www.google-analytics.com/*"]});
  const original = "C:/Users/duany/Documents/xwechat_files/wxid_m7ehqbnw3ny022_81b2/temp/RWTemp/2026-11/d139cae9afa93cfe61bbc8ddbf6d25f7/56550ef16301633a1e4ae631a0ca41cc.mp4";
  const player = new URL("../cinema-video/reference-playback.html",import.meta.url);
  await send("Page.navigate",{url:player.href});
  await until("document.querySelector('video')?.readyState>=2");
  async function runVideo(url) {
    await val("(()=>{const v=document.querySelector('video');v.src="+JSON.stringify(url)+";v.load();window.sampled=[];window.events=[];for(const n of ['playing','waiting','pause','seeking','seeked','ended','error']) v.addEventListener(n,()=>events.push({n,t:v.currentTime}),{signal:(window.ac??=new AbortController()).signal});function take(now,f){sampled.push({t:f.mediaTime,presented:f.presentedFrames});if(!v.ended)v.requestVideoFrameCallback(take)}v.requestVideoFrameCallback(take);return v.play().then(()=>true).catch(()=>false)})()");
    if(!await val("!document.querySelector('video').paused && document.querySelector('video').videoWidth > 0")) return null;
    for(let i=0;i<85;i++){await wait(500);if(await val("document.querySelector('video').ended"))break;}
    return await val("(()=>{let v=document.querySelector('video'),q=v.getVideoPlaybackQuality();return {ended:v.ended,duration:v.duration,rate:v.playbackRate,total:q.totalVideoFrames,dropped:q.droppedVideoFrames,events,sampled}})()");
  }
  let observed=await runVideo(pathToFileURL(original).href);
  let medium="original HEVC file";
  if(!observed?.ended || observed.sampled.length<850) {
    await send("Page.navigate",{url:player.href});await until("document.querySelector('video')?.readyState>=2");
    observed=await runVideo(new URL("../cinema-video/reference-playback.mp4",import.meta.url).href);
    medium="full H.264 local transcode for browser playback";
  }
  assert(observed?.ended && observed.rate===1 && observed.sampled.length>850);
  await writeFile(join(outDir,"video.json"),JSON.stringify({medium,...observed},null,2));
  console.log("Video",medium,observed.total,observed.sampled.length);
  const root=fileURLToPath(new URL("../cinema-motion/repos/",import.meta.url));
  const mime={html:"text/html",js:"text/javascript",css:"text/css",jpg:"image/jpeg",png:"image/png",svg:"image/svg+xml",webp:"image/webp",jpeg:"image/jpeg",ico:"image/x-icon"};
  server=createServer(async(req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1);
    const path=resolve(root,pathname);if(!path.startsWith(resolve(root)+"\\")||!mime[path.split('.').pop()]){res.writeHead(404).end();return;}
    try{res.writeHead(200,{"Content-Type":mime[path.split('.').pop()]}).end(await readFile(path));}catch{res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base="http://127.0.0.1:"+server.address().port+"/";
  const css=(selector,property)=>val("getComputedStyle(document.querySelector("+JSON.stringify(selector)+")).getPropertyValue("+JSON.stringify(property)+")");
  const mouse=(x,y)=>send("Input.dispatchMouseEvent",{type:"mouseMoved",x,y});
  const point=async selector=>val("(()=>{const r=document.querySelector("+JSON.stringify(selector)+").getBoundingClientRect();return {x:Math.min(innerWidth-3,Math.max(3,r.x+r.width/2)),y:Math.min(innerHeight-3,Math.max(3,r.y+r.height/2))}})()");
  const snap=async name=>{let s=await send("Page.captureScreenshot",{format:"jpeg",quality:77});await writeFile(join(outDir,name+".jpg"),Buffer.from(s.data,"base64"));};
  const results={};
  async function load(repo){await send("Page.navigate",{url:base+repo+"/index.html"});await wait(2800);}
  await load("RevealSlideshow");
  const photo=".slide--current .slide__img",mask=".slide--current .slide__img-reveal",skip=".slide--right .slide__img-wrap";
  const orig=await css(photo,"transform"),q=await point(".slide--current .slide__explore");await mouse(q.x,q.y);await wait(650);
  const hover=await css(photo,"transform");await snap("explore-hover");await mouse(10,150);await wait(2150);const leave=await css(photo,"transform");
  const next=await point(skip);await mouse(next.x,next.y);
  await send("Input.dispatchMouseEvent",{type:"mousePressed",...next,button:"left",clickCount:1});await send("Input.dispatchMouseEvent",{type:"mouseReleased",...next,button:"left",clickCount:1});
  const states=[];for(const ms of [60,160,190,210,320,820]){await wait(ms);states.push({mask:await css(mask,"transform"),title:await val("document.querySelector('.slide--current .slide__title').textContent.trim()")});if(states.length===3)await snap("reveal-mid");}
  results.reveal={orig,hover,leave,states};assert.notEqual(hover,leave);assert(new Set(states.map(s=>s.mask)).size>=3);
  await load("ScrollBasedLayoutAnimations");await val("scrollTo(0,document.querySelector('.gallery').getBoundingClientRect().top+scrollY-180)");await wait(1700);
  const g=".gallery__item",start=await css(g,"transform");
  await send("Input.dispatchMouseEvent",{type:"mouseWheel",x:700,y:650,deltaY:660,deltaX:0});
  const layout=[];for(const ms of [100,190,640]){await wait(ms);layout.push({y:await val("scrollY"),matrix:await css(g,"transform")});}
  results.gallery={start,layout};await snap("scroll-gallery");assert.notEqual(start,layout.at(-1).matrix);
  await load("LiquidDistortion");await snap("liquid-start");await click('[data-nav="next"]');await wait(370);await snap("liquid-mid");await wait(1600);await snap("liquid-end");
  results.liquid={canvas:await val("document.querySelectorAll('canvas').length")};assert(results.liquid.canvas>0);
  results.runtimeErrors=errors;await writeFile(join(outDir,"upstream.json"),JSON.stringify(results,null,2));
  console.log("Upstream",JSON.stringify(results));
} finally {
  server?.close();
  if (connection)
    try {
      await Promise.race([connection("Browser.close"), wait(1000)]);
    } catch {}
  sock?.close();
  await wait(700);
  if (browser.exitCode === null) browser.kill();
  const target = resolve(profile);
  if (
    dirname(target) === resolve(tmpdir()) &&
    basename(target).startsWith("algoverse-prototype-qa-")
  )
    await rm(target, {
      recursive: true,
      force: true,
      maxRetries: 4,
      retryDelay: 150,
    }).catch(() => {});
}
