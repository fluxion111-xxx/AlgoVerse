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
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const outDir = fileURLToPath(new URL("./review/visual-revision/", import.meta.url));
const profile = await mkdtemp(join(tmpdir(), "algoverse-prototype-qa-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = spawn(
  process.env.CHROME_EXE ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  [
    "--headless",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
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
let sock, connection;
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
  await send("Runtime.enable");await send("Page.enable");
  await send("Page.navigate",{url:"http://127.0.0.1:4378/cinema/review.html"});
  await until("document.querySelectorAll('#credits article').length===12 && document.querySelectorAll('#cues button').length>10");
  await until("document.querySelector('video').duration>40");
  const button = await val("(()=>{const b=[...document.querySelectorAll('#cues button')].find(x=>x.textContent.includes('进入知识中心'));b.scrollIntoView({block:'center',behavior:'instant'});const r=b.getBoundingClientRect();return {x:r.left+20,y:r.top+8};})()");
  await send("Input.dispatchMouseEvent",{type:"mousePressed",...button,button:"left",clickCount:1});
  await send("Input.dispatchMouseEvent",{type:"mouseReleased",...button,button:"left",clickCount:1});
  await until("!document.querySelector('video').paused && document.querySelector('video').currentTime>20");
  const output = await val("({duration:document.querySelector('video').duration,playingAt:document.querySelector('video').currentTime,credits:document.querySelectorAll('#credits article').length,cues:document.querySelectorAll('#cues button').length})");
  const res=await fetch("http://127.0.0.1:4378/cinema/media/platform-demo.mp4",{headers:{Range:"bytes=0-99"}});
  assert.equal(res.status,206);assert.equal((await res.arrayBuffer()).byteLength,100);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({...output,range:res.status,errors}));
} finally {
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
