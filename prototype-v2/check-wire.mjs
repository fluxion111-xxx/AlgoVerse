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
const outDir = fileURLToPath(new URL("./review/wire/", import.meta.url));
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

  await mkdir(outDir, { recursive: true });
  const base = "http://127.0.0.1:4377/wire/";
  await send("Runtime.enable");
  await send("Page.enable");
  await size(1280, 720, false);
  await go("");
  await until(
    "document.querySelectorAll('.frame img').length===3 && [...document.querySelectorAll('.frame img')].every(x=>x.complete&&x.naturalWidth>0)",
  );
  await screenshot("home.png");
  if (process.argv.includes("--film")) {
    const dir = await mkdtemp(join(tmpdir(), "algoverse-wire-film-")),
      shots = [],
      writes = [];
    const listener = (e) => {
      const packet = JSON.parse(e.data);
      if (packet.method !== "Page.screencastFrame") return;
      const f = packet.params;
      send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(
        () => {},
      );
      const name = "frame-" + String(shots.length).padStart(5, "0") + ".jpg";
      shots.push({ name, ts: f.metadata.timestamp });
      writes.push(writeFile(join(dir, name), Buffer.from(f.data, "base64")));
    };
    sock.addEventListener("message", listener);
    await send("Page.startScreencast", {
      format: "jpeg",
      quality: 88,
      maxWidth: 1280,
      maxHeight: 720,
      everyNthFrame: 1,
    });
    await wait(850);
    await click("#play");
    await wait(14900);
    assert.equal(
      await val("document.querySelector('.reel').dataset.shot"),
      "2",
    );
    await wait(650);
    await send("Page.stopScreencast");
    sock.removeEventListener("message", listener);
    await Promise.all(writes);
    assert(shots.length > 45, "insufficient recorded motion");
    const manifest =
      shots
        .map(
          (f, i) =>
            "file '" +
            f.name +
            "'\nduration " +
            Math.max(0.012, shots[i + 1] ? shots[i + 1].ts - f.ts : 1).toFixed(
              5,
            ),
        )
        .join("\n") +
      "\nfile '" +
      shots.at(-1).name +
      "'\n";
    await writeFile(join(dir, "sequence.txt"), manifest);
    const ffdir = fileURLToPath(
      new URL("../.algoverse-study/ff/", import.meta.url),
    );
    const [build] = (await readdir(ffdir)).filter((x) =>
      x.startsWith("ffmpeg-"),
    );
    const dst = fileURLToPath(
      new URL("./dist/wire/media/home-reel.mp4", import.meta.url),
    );
    const credits = JSON.parse(
      await readFile(
        new URL("./dist/wire/media/credits.json", import.meta.url),
        "utf8",
      ),
    );
    const meta = credits
      .map((x) =>
        [
          x.title,
          x.author,
          x.sourceUrl,
          x.license,
          x.licenseUrl,
          x.changes,
        ].join(" | "),
      )
      .join("\n");
    execFileSync(
      join(ffdir, build, "bin", "ffmpeg.exe"),
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        join(dir, "sequence.txt"),
        "-vf",
        "fps=30,format=yuv420p",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-metadata",
        "title=智算万象 · 射电现场",
        "-metadata",
        "comment=" + meta,
        "-movflags",
        "+faststart",
        dst,
      ],
      { windowsHide: true },
    );
    console.log("Recorded", shots.length, "browser frames");
    if (
      dirname(resolve(dir)) === resolve(tmpdir()) &&
      basename(dir).startsWith("algoverse-wire-film-")
    )
      await rm(dir, { recursive: true, force: true });
  }
  await click('[data-shot="1"]');
  assert.equal(await val("document.querySelector('.reel').dataset.shot"), "1");
  await go("#/library/cs3-course");
  await click(".chapter-entry");
  await until("!!document.querySelector('.chapter-list')");
  await click(".chapter-list a");
  await until("!!document.querySelector('.leaf-figure')");
  await screenshot("library.png");
  await click("#bookmark");
  assert.equal(
    await val(
      "document.querySelector('#bookmark').getAttribute('aria-pressed')",
    ),
    "true",
  );
  await click(".leaf .primary");
  await until("!!document.querySelector('#parameter')");
  assert.equal(
    await val("document.querySelector('#parameter').value"),
    "1,2,1,2",
  );
  await click("#run");
  await until("!!document.querySelector('.verdict')");
  assert.match(
    await val("document.querySelector('.verdict').textContent"),
    /2 对.*0 对/,
  );
  await go("#/lab/join");
  await click("#run");
  await until("!!document.querySelector('.verdict')");
  assert.match(
    await val("document.querySelector('.verdict').textContent"),
    /3 行.*1 行/,
  );
  await screenshot("lab.png");
  await click("#extend");
  await click("#run");
  await until("!!document.querySelector('.verdict')");
  assert.match(
    await val("document.querySelector('.verdict').textContent"),
    /3 行.*0 行/,
  );
  await click(".history-entry:last-child");
  assert.equal(await val("document.querySelector('#parameter').value"), "60");
  await val(
    "document.querySelector('#idea').value='其他研究问题';document.querySelector('#idea-form').requestSubmit()",
  );
  assert.match(
    await val("document.querySelector('#match').textContent"),
    /暂缺/,
  );
  for (const width of [390, 320]) {
    await size(width, 844, true);
    for (const page of [
      "home",
      "library/cs3-course",
      "library/cs3-sorting",
      "library/merge-implementation",
      "lab/join",
      "lab/merge",
    ]) {
      await go("#/" + page);
      assert(
        await val("document.documentElement.scrollWidth<=innerWidth"),
        width + " overflows " + page,
      );
      if (page !== "home")
        assert.equal(
          await val("document.querySelectorAll('main img').length"),
          0,
        );
      if (
        width === 390 &&
        ["home", "library/cs3-course", "lab/join"].includes(page)
      )
        await screenshot("mobile-" + page.replace("/", "-") + ".png");
    }
  }
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await go("#/home");
  await click('[data-shot="2"]');
  assert.equal(
    await val(
      "getComputedStyle(document.querySelector('.frame img')).transform",
    ),
    "none",
  );
  await send("Page.navigate", { url: base + "mobile.html" });
  await until(
    "!!document.querySelector('iframe')?.contentDocument?.querySelector('.reel')",
  );
  await send("Page.navigate", { url: base + "sample.html" });
  await until("document.querySelector('video')?.duration>10");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: desktop, 390/320, course navigation, sample handoff, SQL 3/1 & 3/0, merge 0/2, history, asset scope, reduced motion, iframe and MP4.",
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
