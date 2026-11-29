import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const outDir = fileURLToPath(new URL("./review/", import.meta.url));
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
  const base =
    "http://127.0.0.1:" + (process.env.ALGOVERSE_PREVIEW_PORT || 4376) + "/";
  await send("Runtime.enable");
  await send("Page.enable");
  await size(1440, 900, false);
  await go("");
  await until('document.querySelector(".hero-photo")?.naturalWidth > 0');
  await screenshot("desktop.png");
  assert.equal(
    await val("document.querySelectorAll('[data-photo]').length"),
    4,
  );
  await send("Input.dispatchMouseEvent", {
    type: "mouseWheel",
    x: 800,
    y: 500,
    deltaX: 0,
    deltaY: 320,
  });
  await until(
    'scrollY>100 && parseFloat(document.querySelector(".cover-stage").style.getPropertyValue("--travel"))>0',
  );
  await val("scrollTo(0,0)");
  await click('[data-photo="1"]');
  assert.equal(
    await val('document.querySelector(".hero-photo").alt'),
    "控制大厅的研究人员面对巨幅地图与数据投影",
  );
  await click('[data-tie="right"]');
  await until('document.querySelector("#mini-result").textContent==="2 对"');
  await click('[data-tie="left"]');
  await until('document.querySelector("#mini-result").textContent==="0 对"');
  await val('document.querySelector("#spotlight").scrollIntoView()');
  await screenshot("editorial.png");
  await val("scrollTo(0,0)");
  await click("#open-search");
  await val(
    `document.querySelector('#global-query').value='OpenDSA';document.querySelector('#global-query').dispatchEvent(new Event('input',{bubbles:true}))`,
  );
  assert(
    (await val(
      "document.querySelectorAll('#search-results .resource-row').length",
    )) > 0,
  );
  await click("#close-search");
  await go("#/knowledge");
  await screenshot("knowledge.png");
  assert.equal(
    await val(
      "document.querySelectorAll('#library-list .resource-row').length",
    ),
    5,
  );
  await click("#library-list .resource-row");
  await until("!!document.querySelector('.reader')");
  await until(
    "document.querySelector('[data-gallery-detail-image]').style.viewTransitionName==='resource-photograph'",
  );
  assert(
    await val(
      "document.querySelector('.reader-plate img').src.endsWith('/archive.webp')",
    ),
  );
  assert(await val("document.querySelectorAll('.related-reading a').length>0"));
  await click("#bookmark");
  assert.equal(
    await val(
      "document.querySelector('#bookmark').getAttribute('aria-pressed')",
    ),
    "true",
  );
  await val("document.querySelector('#reader-notes').value='追踪同键次序'");
  await click("#save-note");
  await go("#/knowledge");
  await click("#library-list .resource-row");
  await until("!!document.querySelector('#reader-notes')");
  assert.equal(
    await val("document.querySelector('#reader-notes').value"),
    "追踪同键次序",
  );
  await go("#/experiments");
  assert(
    await val(
      "document.querySelector('#idea').offsetWidth>document.querySelector('.idea-layout').offsetWidth*.65",
    ),
    "idea editor should use the writing column",
  );
  await screenshot("experiments.png");
  await val(
    "const unmatched=document.querySelector('#idea');unmatched.value='研究木星潮汐';unmatched.dispatchEvent(new Event('input',{bubbles:true}))",
  );
  await click("#idea-form button");
  assert.match(
    await val("document.querySelector('#matches').textContent"),
    /暂缺匹配引擎/,
  );
  await click('[data-prompt="join"]');
  await click("#idea-form button");
  await click('[data-adopt="join"]');
  await until("!!document.querySelector('.bench-panel')");
  await click('[data-view="notes"]');
  await val(
    `const hyp=document.querySelector('#hypothesis');hyp.value='ON 会保留更多行';hyp.dispatchEvent(new Event('input',{bubbles:true}));const pred=document.querySelector('#prediction');pred.value='gt';pred.dispatchEvent(new Event('input',{bubbles:true}));`,
  );
  await click('[data-view="design"]');
  await click('[data-run="pair"]');
  await until("!!document.querySelector('.diagnosis h3')");
  assert.equal(
    await val("document.querySelector('.diagnosis h3').textContent"),
    "实测支持预测",
  );
  assert.deepEqual(
    await val(
      "Array.from(document.querySelectorAll('.comparison tbody')).map(x=>x.rows.length)",
    ),
    [3, 1],
  );
  assert.deepEqual(
    await val(
      "Array.from(document.querySelectorAll('.metric-chart strong')).map(x=>x.textContent)",
    ),
    ["3", "1"],
  );
  await screenshot("workbench.png");
  await click("[data-extend]");
  assert.equal(await val("document.querySelector('#parameters').value"), "100");
  await click('[data-run="pair"]');
  await until("!!document.querySelector('.diagnosis h3')");
  assert.deepEqual(
    await val(
      "Array.from(document.querySelectorAll('.comparison tbody')).map(x=>x.rows[0].cells[x.rows[0].cells.length-1].textContent)",
    ),
    ["NULL", "查询返回零行。"],
  );
  await go("#/workbench/join/history");
  assert.equal(await val("document.querySelector('#history-run').length"), 4);
  await go("#/workbench/merge");
  await click('[data-run="pair"]');
  await until("!!document.querySelector('.diagnosis')");
  assert.match(
    await val("document.querySelector('.diagnosis').innerText"),
    /右优先逆序 2 对。左优先逆序 0 对/,
  );
  await size(390, 844, true);
  await go("");
  await until('document.querySelector(".hero-photo")?.naturalWidth > 0');
  await click('[data-photo="0"]');
  await wait(850);
  await screenshot("mobile.png");
  await click("#nav-menu");
  assert(await val("!document.querySelector('#menu').hidden"));
  await click('#menu a[href="#/knowledge"]');
  await until("!!document.querySelector('.library')");
  for (const route of [
    "#/knowledge",
    "#/read/outer-join",
    "#/experiments",
    "#/workbench/join",
    "#/workbench/merge/history",
  ]) {
    await go(route);
    assert(
      await val("document.documentElement.scrollWidth<=innerWidth"),
      route + " overflows",
    );
  }
  await size(320, 720, true);
  for (const route of [
    "",
    "#/knowledge",
    "#/experiments",
    "#/workbench/join",
  ]) {
    await go(route);
    assert(
      await val("document.documentElement.scrollWidth<=innerWidth"),
      "320px " + route + " overflows",
    );
  }
  await size(390, 844, true);
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await go("");
  assert(
    await val(
      "matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle(document.querySelector('.hero-photo')).transform==='none'",
    ),
  );
  await send("Page.navigate", { url: base + "mobile.html" });
  await until(
    "!!document.querySelector('iframe')?.contentDocument?.querySelector('.field-copy h1')",
  );
  assert(
    (await val("document.querySelector('iframe').contentWindow.innerWidth")) <=
      390,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Desktop and mobile PASS. Catalog, reader, bookmarks, search, gallery, idea match, predictions, SQL 3/1, merge 0/2, persistence, mobile routes and iframe. No browser exceptions.",
  );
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
