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
const outDir = fileURLToPath(new URL("./", import.meta.url));
const profile = await mkdtemp(join(tmpdir(), "algoverse-prototype-qa-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = spawn(
  process.env.CHROME_EXE ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  [
    "--headless",
    "--disable-gpu",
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

  await send("Runtime.enable"); await send("Page.enable"); await size(1000,620,false);
  await send("Page.navigate", {url:new URL("./reference-playback.html",import.meta.url).href});
  await until("document.querySelector('video')?.readyState>=2");
  await val("document.querySelector('video').play()");
  for(let i=0;i<36;i++) { await wait(1000);if(await val("document.querySelector('video').ended"))break; }
  const observation=await val("({duration:document.querySelector('video').duration,ended:document.querySelector('video').ended,rate:document.querySelector('video').playbackRate,events:playEvents,frames:framesPlayed,quality:document.querySelector('video').getVideoPlaybackQuality().toJSON?.()})");
  await writeFile(new URL('./playback-observation.json',import.meta.url),JSON.stringify(observation,null,2));
  assert(observation.ended && observation.frames.length>800 && observation.events.every(e=>!['seeking','seeked','error'].includes(e.type)));
  console.log(JSON.stringify({ended:observation.ended,rate:observation.rate,frames:observation.frames.length,events:observation.events.map(e=>e.type),duration:observation.duration}));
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
