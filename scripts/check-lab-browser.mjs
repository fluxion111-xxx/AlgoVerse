// Run against the normal local npm service. Chrome uses a fresh guest profile.
import assert from "node:assert/strict";
import { labSpaces } from "../src/lib/labSpaces.ts";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = "http://localhost:3000";
const profile = await mkdtemp(join(tmpdir(), "algoverse-lab-browser-"));
const executable =
  process.env.CHROME_BIN ||
  (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome");
const chrome = spawn(
  executable,
  [
    "--headless=new",
    "--disable-extensions",
    "--disable-background-networking",
    ...(process.argv.includes("--no-webgl") ? ["--disable-webgl"] : []),
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
    "--disable-backgrounding-occluded-windows",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1",
    "--user-data-dir=" + profile,
    "--window-size=1320,940",
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);
const closed = new Promise((resolve) => chrome.once("exit", resolve));
let socket;
let evaluate;
async function until(check, label, timeout = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const value = await check();
      if (value) return value;
    } catch (e) {
      if (chrome.exitCode != null) throw e;
    }
    await delay(250);
  }
  const location =
    evaluate && (await evaluate("location.href+' '+document.body.innerText.slice(-500)").catch(() => ""));
  throw new Error("等待超时 · " + label + " " + (location || ""));
}
try {
  const [port] = (
    await until(() => readFile(join(profile, "DevToolsActivePort"), "utf8"), "Chrome 启动", 20000)
  ).split(/\r?\n/);
  const target = (await (await fetch("http://127.0.0.1:" + port + "/json/list")).json()).find(
    (t) => t.type === "page",
  );
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const requests = new Map();
  let seq = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) return;
    const reply = requests.get(message.id);
    if (reply) {
      requests.delete(message.id);
      message.error ? reply.reject(Error(message.error.message)) : reply.resolve(message.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      requests.set(id, { resolve, reject });
      socket.send(JSON.stringify({ method, params, id }));
    });
  evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails)
      throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  async function has(selector) {
    return until(() => evaluate("!!document.querySelector(" + JSON.stringify(selector) + ")"), selector);
  }
  async function navigate(url, selector) {
    await send("Page.navigate", { url: new URL(url, origin).href });
    await until(
      () =>
        evaluate(
          "document.readyState==='complete' && location.pathname===" +
            JSON.stringify(new URL(url, origin).pathname),
        ),
      url,
    );
    await has(selector);
  }
  async function click(selector) {
    await has(selector);
    await evaluate("document.querySelector(" + JSON.stringify(selector) + ").click()");
  }
  async function button(label) {
    const expr =
      "[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===" +
      JSON.stringify(label) +
      " && !e.disabled)";
    await until(() => evaluate("!!" + expr), label);
    await evaluate("(" + expr + ").click()");
  }
  async function set(selector, value) {
    await evaluate(
      "(()=>{const el=document.querySelector(" +
        JSON.stringify(selector) +
        "); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el," +
        JSON.stringify(value) +
        "); el.dispatchEvent(new Event('input',{bubbles:true}));})()",
    );
  }
  async function textSeen(value) {
    await until(() => evaluate("document.body.innerText.includes(" + JSON.stringify(value) + ")"), value);
  }
  const runId = () => evaluate("new URL(location.href).searchParams.get('runId')");
  async function saved(previous) {
    await until(async () => {
      const id = await runId();
      return id && id !== previous;
    }, "保存并回到工作台");
    await has("#run-results");
    return runId();
  }
  async function capture(name) {
    if (!process.argv.includes("--screenshots")) return;
    const dir = new URL("../.algoverse-dev/lab-review/", import.meta.url);
    await mkdir(dir, { recursive: true });
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(new URL(name + ".png", dir), Buffer.from(data, "base64"));
  }
  await send("Page.enable");
  await navigate("/", "main");
  await navigate("/ai-tutor", "main");
  await textSeen("和阿洛聊聊");
  const stage = ".spatial-stage[data-renderer]";
  async function entrance() {
    await navigate("/experiments", stage);
    await until(
      () =>
        evaluate(
          "[...document.querySelectorAll('.spatial-print img')].filter(i=>i.complete && i.naturalWidth>0).length>=3",
        ),
      "多张摄影载入",
    );
    assert.ok(
      await evaluate(
        "Math.abs(document.querySelector('.av-header').getBoundingClientRect().bottom-document.querySelector('.lab-immersive').getBoundingClientRect().top)<1 && document.documentElement.scrollHeight<=innerHeight+1",
      ),
    );
    assert.equal(
      await evaluate(
        "!!document.querySelector('.lab-immersive form,.directory-index,.space-menu,.task-index,.lab-rows')",
      ),
      false,
    );
  }
  const sample = `(()=>{
    const link=document.querySelector('.spatial-print');
    const matrix=link.parentElement.style.transform.match(/matrix3d\\(([^)]+)\\)/)[1].split(',').map(Number);
    return {z:matrix[14],near:link.getBoundingClientRect().width,far:document.querySelector('[data-room=database]')?.getBoundingClientRect().width??0};
  })()`;
  async function wheel(delta) {
    await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 420, y: 395, deltaX: 0, deltaY: delta });
  }
  async function pointOn(room) {
    return evaluate(`(()=>{
      const a=document.querySelector('[data-room="${room}"]');
      if(!a)return null;
      const r=a.getBoundingClientRect();
      const stage=a.closest(".spatial-stage");
      const depth=el=>Number(el.style.zIndex);
      const nearer=[...stage.querySelectorAll(".spatial-print")].filter(el=>depth(el)>depth(a)).map(el=>el.getBoundingClientRect());
      for(const fx of [.5,.3,.7,.15,.85])for(const fy of [.5,.3,.7]){
        const x=r.left+r.width*fx,y=r.top+r.height*fy;
        if(!document.elementFromPoint(x,y)?.closest(".spatial-stage"))continue;
        if(nearer.every(b=>x<b.left || x>b.right || y<b.top || y>b.bottom))return {x,y};
      }
      return null;
    })()`);
  }
  async function enterRoom(room, selector, overlapPoint) {
    const pt =
      overlapPoint ??
      (await until(() => pointOn(room), "可点击的照片 " + room, 5000).catch(async (error) => {
        await capture("blocked-" + room);
        console.error(
          "照片定位",
          room,
          await evaluate(
            `(()=>{const a=document.querySelector('[data-room="${room}"]');if(!a)return {path:location.pathname,rooms:[...document.querySelectorAll('[data-room]')].map(e=>e.dataset.room)};const r=a.getBoundingClientRect();return {bounds:r.toJSON(),rail:document.querySelector("input[type=range]").value,center:[...document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2)].map(e=>e.dataset.room||e.tagName),matrix:a.parentElement.style.transform};})()`,
          ),
        );
        throw error;
      }));
    const start = await evaluate(sample);
    await send("Input.dispatchMouseEvent", { type: "mousePressed", ...pt, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...pt, button: "left", clickCount: 1 });
    await has('[data-travelling="true"]');
    await until(
      () =>
        evaluate("location.pathname==='/experiments' && Math.abs((" + sample + ").z-(" + start.z + "))>.02"),
      "先推近再进入",
    );
    await until(() => evaluate("location.pathname==='/experiments/room/" + room + "'"), "直接进入 " + room);
    await has(selector);
  }
  await entrance();
  await delay(300);
  const backend = await evaluate("document.querySelector('.spatial-stage').dataset.renderer");
  assert.equal(backend, process.argv.includes("--no-webgl") ? "css3d" : "webgl");
  if (process.argv.includes("--tour")) {
    const tasks = new Set();
    // Visit published rooms using the actual camera rail and pointer, including the far end.
    const rooms = await evaluate(
      "[...new Set([...document.querySelector('a.spatial-print').parentElement.children].map(a=>a.dataset.room).filter(Boolean))]",
    );
    const order = labSpaces.map((room) => room.id);
    assert.ok(rooms.length > 1 && rooms.every((room) => order.includes(room)));
    for (const [index, room] of order.entries()) {
      if (index) await entrance();
      const point = await evaluate(
        `(()=>{const r=document.querySelector('input[aria-label="镜头位置"]').getBoundingClientRect();return {x:r.left+6+(r.width-12)*${index / (order.length - 1)},y:r.top+r.height/2};})()`,
      );
      await send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        ...point,
        button: "left",
        clickCount: 1,
      });
      await until(
        () =>
          evaluate(
            `Math.abs(Number(document.querySelector('input[aria-label="镜头位置"]').value)-${Math.round((1000 * index) / (order.length - 1))})<14`,
          ),
        "定位 " + room,
      );
      await delay(1000);
      if (index === Math.floor(order.length / 2) || index === order.length - 1) {
        await capture("gallery-" + backend + "-" + room);
      }
      await enterRoom(room, ".room-tools");
      await click(".room-tools [data-workspace-switch]");
      await click(".room-tools [data-room-library]");
      const ids = await evaluate(
        "[...document.querySelectorAll('.room-tools a[data-task]')].map(a=>new URL(a.href).pathname.split('/').pop())",
      );
      assert.ok(ids.length && ids.every((id) => id && !tasks.has(id)));
      ids.forEach((id) => tasks.add(id));
      console.log("通过 · 点选照片进入", room, "室内任务", ids.length);
    }
    assert.equal(tasks.size, 50);
    console.log("通过 ·", backend, order.length, "个实验室，共", tasks.size, "个独立任务");
  } else {
    if (!process.argv.includes("--touch")) {
      const initial = await evaluate(sample);
      await capture("directory");
      assert.equal(await evaluate("document.querySelectorAll('.spatial-print').length>2"), true);
      await evaluate(
        "window.motionSamples=[];window.traceSpatialFrames=()=>{window.motionSamples.push((" +
          sample +
          "));if(window.motionSamples.length<40)requestAnimationFrame(window.traceSpatialFrames)};requestAnimationFrame(window.traceSpatialFrames)",
      );
      await wheel(240);
      await until(() => evaluate("window.motionSamples.length>=40"), "连续拍摄镜头运动");
      const moved = await evaluate(sample);
      const frames = await evaluate("new Set(window.motionSamples.map(p=>p.z.toFixed(3))).size");
      assert.ok(frames >= 5 && Math.abs(moved.z - initial.z) > 1);
      assert.ok(
        moved.near / initial.near > moved.far / initial.far && moved.far > initial.far,
        "近处照片放大更快",
      );
      await capture("entrance-travel");
      await wheel(-240);
      await until(async () => Math.abs((await evaluate(sample)).z - initial.z) < 0.025, "镜头倒退");
      console.log(
        "通过 ·",
        backend,
        "全屏透视镜头",
        frames,
        "个不同位置；推进",
        Math.abs(moved.z - initial.z).toFixed(2),
        "单位；近/远照片放大",
        (moved.near / initial.near).toFixed(2),
        (moved.far / initial.far).toFixed(2),
      );
      const overlap = await evaluate(`(()=>{
    const depth=a=>new DOMMatrix(a.style.transform.split("matrix3d")[1]?"matrix3d"+a.style.transform.split("matrix3d")[1]:"").m43;
    for(let y=180;y<innerHeight-85;y+=13)for(let x=30;x<innerWidth-30;x+=13){
      const stack=[...new Set(document.elementsFromPoint(x,y).map(e=>e.closest('.spatial-print')).filter(Boolean))]
        .filter(a=>{const r=a.getBoundingClientRect();return x>r.left+10 && x<r.right-10 && y>r.top+10 && y<r.bottom-10;})
        .sort((a,b)=>depth(b)-depth(a));
      if(stack.length>1)return {x,y,front:stack[0].dataset.room,back:stack[1].dataset.room};}return null;})()`);
      assert.ok(overlap, "至少两张照片遮挡同一像素");
      await enterRoom(overlap.front, ".room-tools", { x: overlap.x, y: overlap.y });
      console.log("通过 · 在重叠像素选中", overlap.front, "后方为", overlap.back);
      await entrance();
      await enterRoom("database", ".room-tools");
      await click(".room-tools [data-workspace-switch]");
      await click('.room-tools a[href*="/room/database/sql-null-workshop"]');
      await until(
        () =>
          evaluate(
            `location.pathname==="/experiments/room/database/sql-null-workshop" && document.querySelector(".lab-title")?.textContent==="NULL 与三值逻辑" && document.querySelector('textarea[aria-label="SQL 编辑器"]')?.value.includes("discount")`,
          ),
        "在室内更换实际工作台",
      );
      await set(
        'textarea[aria-label="SQL 编辑器"]',
        "SELECT COUNT(*) AS n FROM orders WHERE discount IS NULL;",
      );
      await button("运行查询");
      await textSeen("2400");
      await entrance();
      await enterRoom("programming", ".room-tools");
      await click(".room-tools [data-workspace-switch]");
      await click('.room-tools a[href*="/room/programming/code-loop-invariant"]');
      await has('textarea[aria-label="程序源码"]');
      await button("运行到结束");
      await textSeen("结果 result");
      assert.ok(
        await evaluate(
          "[...document.querySelectorAll('tr')].some(r=>r.textContent.includes('结果 result') && r.textContent.endsWith('15'))",
        ),
      );
      console.log("通过 · 点击前后景照片，镜头推进后直接运行 SQL 与程序");
      await navigate("/experiments/room/structures/sorting", ".lab-return a");
      const knowledge = await evaluate("document.querySelector('.lab-return a').href");
      await navigate(knowledge, "#knowledge-topic");
      await click('a[href*="/experiments/room/structures/sorting?"]');
      await has("#simulation-values");
      await set("#simulation-values", "3, 2, 1");
      await set("textarea[name=hypothesis]", "倒序需要三次交换");
      await button("运行一轮 →");
      const first = await saved();
      await has("#frame-evidence");
      await evaluate("window.scrollTo(0,0)");
      assert.equal(
        await evaluate("getComputedStyle(document.querySelector('.lab-station .lab-intro')).display"),
        "block",
      );
      assert.ok(
        await evaluate(
          "getComputedStyle(document.querySelector('.simulation-panel')).backgroundImage.includes('rgb(19, 19, 19)') || parseInt(getComputedStyle(document.querySelector('.simulation-panel')).color.match(/\\d+/)[0])>180",
        ),
      );
      await capture("sorting");
      await textSeen("倒序需要三次交换");
      await button("单步");
      await textSeen("1 /");
      await set("#simulation-values", "1, 2, 3");
      await button("运行一轮 →");
      await saved(first);
      await has(".experiment-report-table tbody tr:nth-child(2)");
      console.log("通过 · 知识点往返、两轮排序、轨迹与历史基线");
      await navigate("/experiments/room/compiler/syntax-operator-tree", ".studio textarea");
      await set(".studio textarea", "let sum = (2+3)*4;");
      await button("解析源码");
      await has(".syntax-tree li:nth-child(7)");
      await button("*");
      assert.equal(
        await evaluate(
          "document.querySelector('.studio textarea').selectionEnd-document.querySelector('.studio textarea').selectionStart",
        ),
        1,
      );
      await set(".studio textarea", "let =");
      await button("解析源码");
      await has(".studio [role=alert]");
      await navigate("/experiments/room/events/message-lamport", ".event-list li");
      await button("投递 #1 · A → B");
      await textSeen("收信 #1");
      assert.equal(await evaluate("document.querySelectorAll('.clock-lanes strong')[1].textContent"), "3");
      await navigate("/experiments/room/git/git-index-worktree", ".studio fieldset");
      await button("重放当前操作");
      await has(".git-files dd");
      assert.deepEqual(
        await evaluate("[...document.querySelectorAll('.git-files dd')].map(e=>e.textContent)"),
        ["版本二", "版本一", "初始笔记"],
      );
      await button("提交暂存区");
      await until(
        () => evaluate("document.querySelectorAll('.git-files dd')[2]?.textContent==='版本一'"),
        "真实暂存提交",
      );
      await button("记录当前观测");
      await button("保存本轮");
      const gitId = await saved();
      await textSeen("引擎实测");
      await navigate("/experiments/room/graphics/camera-projection", ".render-viewport");
      await until(() => evaluate("!!document.querySelector('.live-measure b')?.textContent"), "实际投影");
      const width = () => evaluate("Number(document.querySelectorAll('.live-measure b')[1].textContent)");
      const nearWidth = await width();
      await set('input[aria-label="相机距离"]', "10");
      await until(async () => (await width()) < nearWidth, "透视缩小");
      await evaluate(
        "(()=>{let el=document.querySelector('.projection-controls select');el.value='orthographic';el.dispatchEvent(new Event('change',{bubbles:true}));})()",
      );
      await delay(250);
      const ortho = await width();
      await set('input[aria-label="相机距离"]', "5");
      await delay(250);
      assert.equal(await width(), ortho);
      await capture("graphics");
      await navigate("/experiments/compare", ".lab-history-row");
      await has('a[href="/experiments/runs/' + gitId + '"]');
      console.log("通过 · 源码定位、消息因果、真实 Git 暂存、三维投影与记录");
      for (const [old, destination] of [
        ["/experiments/algorithms/sorting", "/experiments/room/structures/sorting"],
        ["/experiments/catalog", "/experiments"],
        ["/experiments/lab/code-recursive-stack", "/experiments/room/programming/code-recursive-stack"],
        ["/professional/programming/maze.html", "/experiments/room/programming"],
      ]) {
        await send("Page.navigate", { url: origin + old });
        await until(
          () =>
            evaluate(
              "location.pathname===" + JSON.stringify(destination) + " && document.readyState==='complete'",
            ),
          old,
        );
      }
      assert.equal(
        await evaluate("fetch('/experiments/lab/variable-scope').then(r=>r.status)"),
        404,
      );
      console.log("通过 · 原首页、阿洛入口、旧书签与归档页");
    }
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    await entrance();
    assert.equal(await evaluate("document.documentElement.scrollWidth <= 391"), true);
    await capture("mobile");
    const beforeTouch = await evaluate(sample);
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 520 }] });
    for (const y of [490, 465, 440, 415])
      await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 200, y }] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await until(async () => Math.abs((await evaluate(sample)).z - beforeTouch.z) > 1, "触屏滑动");
    assert.equal(await evaluate("location.pathname"), "/experiments");
    await delay(900);
    const tap = await until(() => pointOn("database"), "触屏可见的数据库照片");
    await evaluate(
      `window.touchTrace=[];for(const type of ["pointerdown","pointerup","click","pointercancel"])window.addEventListener(type,e=>window.touchTrace.push([type,e.clientX,e.clientY,e.target.className]),true)`,
    );
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [tap] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await until(
      () => evaluate("location.pathname==='/experiments/room/database'"),
      "触屏点选进入数据库",
      8000,
    ).catch(async (error) => {
      console.error(
        "触屏轨迹",
        tap,
        await evaluate(
          "({events:window.touchTrace,flight:document.querySelector('.spatial-stage')?.dataset.travelling})",
        ),
      );
      throw error;
    });
    await has("#knowledge-lab");
    for (const [space, id, selector] of [
      ["programming", "code-loop-invariant", "textarea[aria-label='程序源码']"],
      ["database", "sql-group-workshop", "textarea[aria-label='SQL 编辑器']"],
      ["circuits", "digital-mux", "svg[aria-label],svg[role=img]"],
      ["learning", "train-holdout", "textarea"],
      ["graphics", "camera-clip", ".render-viewport"],
      ["compiler", "syntax-token-spans", ".studio textarea"],
      ["git", "git-fast-forward", ".studio fieldset"],
      ["events", "message-concurrency", ".clock-lanes"],
    ]) {
      await navigate("/experiments/room/" + space + "/" + id, selector);
      assert.ok(await evaluate("document.documentElement.scrollWidth<=391"), "手机工作台溢出 " + id);
    }
    console.log("通过 · 手机全屏、滑动、触摸照片直达工作台和八类工作台布局");
  }
} finally {
  socket?.close();
  chrome.kill();
  await Promise.race([closed, delay(1500)]);
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }).catch(() => {});
}
