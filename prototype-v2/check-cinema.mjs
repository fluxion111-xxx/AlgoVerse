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
    throw Error("Timed out: " + expr + " @ " + await val("location.href") + " " + JSON.stringify(await val("window.routeFrames")));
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

  async function checkHeroLayout(width, height, mobile = false) {
    await size(width, height, mobile);
    await go("");
    const layout = await val(`(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const hero = rect(".hero"), header = rect(".masthead"), brand = rect(".brand");
      const nav = rect(".masthead nav"), tools = rect(".nav-tools");
      const title = rect(".hero-type h1"), dock = rect(".scene-player");
      return {
        ratio: hero.height / innerHeight,
        fullWidth: Math.abs(hero.width - document.documentElement.clientWidth) < 1,
        nextContentBelow: [".stage-heading .eyebrow", ".stage-heading h2", ".course-feature"]
          .every(selector => rect(selector).top >= innerHeight),
        joined: Math.abs(rect("#knowledge").top - hero.bottom) < 1 &&
          document.querySelector(".hero").nextElementSibling.id === "knowledge",
        navAligned: nav.left >= brand.left - 1 &&
          (nav.top >= brand.bottom ? nav.left - brand.left <= 2 :
            nav.left - brand.right < 38 && nav.right <= tools.left),
        titleFits: title.top >= header.bottom && rect(".hero-type .actions").bottom < hero.bottom - 8,
        dockFits: dock.top >= header.bottom && dock.bottom < hero.bottom - 8,
        titleClear: title.right <= dock.left || title.top >= dock.bottom,
        stripped: !document.querySelector(".hero-base,#explore-down,.scroll-mark,.hero .sample-link"),
      };
    })()`);
    const message = width + "×" + height + " " + JSON.stringify(layout);
    assert(layout.ratio >= 0.899 && layout.ratio <= 0.96, message);
    assert(layout.fullWidth && layout.nextContentBelow && layout.joined && layout.navAligned && layout.titleFits && layout.dockFits && layout.titleClear && layout.stripped, message);
  }

  await mkdir(outDir, { recursive: true });
  const base = "http://127.0.0.1:4378/cinema/";
  await send("Runtime.enable");
  await send("Page.enable");
  await checkHeroLayout(1440, 900);
  console.log("Homepage loaded");
  const rendered = await val("window.cinemaReady");
  assert.equal(rendered, "webgl");
  const evidence = {heroRenderer:rendered, checked:[], observations:{}, visibleImages:{}};
  const obs = evidence.observations;
  const imagePaths = selector => val(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(img=>new URL(img.currentSrc || img.src).pathname)`);
  const pointer = async (selector, press = true) => {
    const pos = await val(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});if(!n)throw Error("Missing " + ${JSON.stringify(selector)});const r=n.getBoundingClientRect();return {x:r.left+r.width*.5,y:r.top+r.height*.5}})()`);
    await send("Input.dispatchMouseEvent", {type:"mouseMoved", ...pos});
    if (press) {
      await send("Input.dispatchMouseEvent", {type:"mousePressed", ...pos, button:"left",clickCount:1});
      await send("Input.dispatchMouseEvent", {type:"mouseReleased", ...pos, button:"left",clickCount:1});
    }
  };
  const wheel = deltaY => send("Input.dispatchMouseEvent",{type:"mouseWheel",x:780,y:570,deltaY,deltaX:0});
  const scrollToPart = selector => val(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({behavior:"smooth",block:"center"})`);
  const track = "document.querySelector('#scene-progress').value";
  const current = "document.querySelector('.scene-dock button[aria-pressed=true]').dataset.scene";
  const brand = "document.querySelector('.hero-type').innerText";
  // Keep transition evidence across compositor stalls during real-time capture.
  // Polling for a 430ms transient can miss a successful cross-document reveal.
  const observeRoute = `(() => {
    window.routeFrames=[];
    const observe=()=>{const phase=document.documentElement?.dataset.routeMotion;
      if(phase) window.routeFrames.push({phase, transform:getComputedStyle(document.querySelector('.route-curtain')).transform});
    };
    new MutationObserver(observe).observe(document,{subtree:true,attributes:true,attributeFilter:['data-route-motion']});
  })()`;
  await send("Page.addScriptToEvaluateOnNewDocument",{source:observeRoute});
  await val(observeRoute);
  const routeTo = async (selector, appears) => {
    await val("window.routeFrames.length=0");
    await pointer(selector);
    await until(appears);
    await until("window.routeFrames?.some(f=>f.phase==='uncover')");
    const frames=await val("window.routeFrames");
    (obs.navigation ||= []).push({link:selector,frames});
    await until("!document.documentElement.dataset.routeMotion");
  };
  const checkImages = async (name, selector) => {
    evidence.visibleImages[name] = await imagePaths(selector);
    assert(await val(`Promise.all([...document.querySelectorAll(${JSON.stringify(selector)})].map(i=>{const copy=new Image();copy.src=i.src;return copy.decode()})).then(()=>true)`));
  };
  await checkImages("home",".scene-dock img,.lab-image img");
  await checkImages("courseFeature",".knowledge-grid img");
  let firstBrand = await val(brand);
  assert.equal(await val("document.querySelectorAll('[data-scene]').length"),4);
  // Watch an entire real timer cycle, including the wrap. No timer overrides.
  const sequence = [Number(await val(current))];
  while(sequence.length < 5) {
    const n = (sequence.at(-1)+1)%4;
    await until(`${current} === "${n}"`);
    sequence.push(n);
    assert.equal(await val(brand),firstBrand);
  }
  obs.automaticSequence = sequence;
  console.log("Automatic loop verified", sequence);
  assert(await val("!document.querySelector('#toggle-scenes,.hero-caption,.scene-dock button span')"));
  assert(await val("!!document.querySelector('footer a[href*=photos]')"));
  await pointer('[data-scene="3"]');
  await until("document.querySelector('#hero-media').dataset.liquidProgress>0 && document.querySelector('#hero-media').dataset.liquidProgress<1");
  obs.liquidMidpoint = await val("document.querySelector('#hero-media').dataset.liquidProgress");
  assert.equal(await val(brand),firstBrand);
  await until("document.querySelector('#hero-media').dataset.liquidIndex==='3'");
  await wait(450);
  assert((await val(track))>0);
  await pointer("#open-search");
  await val("document.querySelector('#query').value='OpenDSA';document.querySelector('#query').dispatchEvent(new Event('input'))");
  assert.equal(await val("document.querySelectorAll('#search-results a').length"),3);
  await pointer("#search-dialog [data-close]");
  await pointer('[data-scene="0"]'); await screenshot("home.png");
  await until("document.querySelector('#merge-metric').textContent==='0 对'");
  await click('[data-tie="right"]');
  await until("document.querySelector('#merge-metric').textContent==='2 对'");
  await scrollToPart("#experiment"); await screenshot("home-experiment.png");
  await scrollToPart("#knowledge"); await screenshot("home-knowledge.png");
  await scrollToPart(".idea-section"); await screenshot("home-idea.png");
  await go(""); await val("window.cinemaReady");
  const motionFilm = process.argv.includes("--motion-film");
  if (motionFilm || process.argv.includes("--film")) {
    const dir = await mkdtemp(join(tmpdir(), "algoverse-cinema-film-")),
      shots = [],
      writes = [];
    const listener = (e) => {
      const p = JSON.parse(e.data);
      if (p.method !== "Page.screencastFrame") return;
      const f = p.params;
      send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(
        () => {},
      );
      const name = "f" + String(shots.length).padStart(6, "0") + ".jpg";
      shots.push({ name, ts: f.metadata.timestamp });
      writes.push(writeFile(join(dir, name), Buffer.from(f.data, "base64")));
    };
    sock.addEventListener("message", listener);
    const started = performance.now();
    await send("Page.startScreencast", {
      format: "jpeg",
      quality: 86,
      maxWidth: 1440,
      maxHeight: 900,
      everyNthFrame: 1,
    });
    const cue = async (name, task, pause = 600) => {
      evidence.checked.push({
        seconds: +((performance.now() - started) / 1000).toFixed(2),
        action: name,
      });
      console.log(name);
      await task();
      await wait(pause);
    };
    if (motionFilm) {
      async function rollTo(selector, fraction, steps = 7) {
        const delta = await val(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().top - innerHeight * ${fraction}`);
        for (let i = 0; i < steps; i++) {
          await wheel(delta / steps);
          await wait(115);
        }
        await wait(260);
      }
      const style = (selector, name) =>
        val(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(name)}]`);
      const pixels = () => val(`(() => {
        const canvas = document.getElementById("fold-grid");
        const rgba = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        let sum = 0;
        for (let i = 3; i < rgba.length; i += 4) sum = (Math.imul(sum, 31) + rgba[i]) >>> 0;
        return sum;
      })()`);
      await val("window.scrollTo({top:0,behavior:'instant'})");
      await wait(1000);
      await cue("全宽摄影与原有轮播", () => pointer('[data-scene="1"]'), 1500);
      await cue("滚动带入底边光线", async () => {
        const initial = await style(".opening-light i", "transform");
        await rollTo("#knowledge", 0.53);
        assert.notEqual(await style(".opening-light i", "transform"), initial);
      }, 700);
      await cue("课程摄影揭幕和内层视差", async () => {
        const initialMask = await style(".course-frame", "clipPath");
        const initialDepth = await style(".course-depth", "transform");
        await rollTo(".knowledge-scroll", 0.28);
        assert.notEqual(await style(".course-frame", "clipPath"), initialMask);
        assert.notEqual(await style(".course-depth", "transform"), initialDepth);
      }, 1000);
      await cue("数学曲面随滚动变形", async () => {
        await rollTo(".fold-interlude", 0.65);
        const initial = await pixels();
        await rollTo(".fold-interlude", 0.38, 5);
        assert(initial !== 0 && await pixels() !== initial);
      }, 850);
      await cue("鼠标使网格同一区域弯曲", async () => {
        const y = await val("document.querySelector('.fold-interlude').getBoundingClientRect().top + 65");
        const initial = await pixels();
        for (const x of [430, 630, 830, 1030, 1190]) {
          await send("Input.dispatchMouseEvent", {type:"mouseMoved", x, y, pointerType:"mouse"});
          await wait(190);
        }
        assert.notEqual(await pixels(), initial);
        await send("Input.dispatchMouseEvent", {type:"mouseMoved", x:1190, y:y-95});
      }, 850);
      await cue("实验标题分行升起", async () => {
        await rollTo(".experiment-heading h2", 0.89);
        const line = ".experiment-heading .reveal-line:nth-of-type(2) > span";
        const partial = await style(line, "transform");
        await rollTo(".experiment-heading h2", 0.46, 6);
        assert.notEqual(await style(line, "transform"), partial);
        await pointer('[data-tie="right"]');
        await until("document.querySelector('#merge-metric').textContent==='2 对'");
      }, 1050);
      await cue("明暗叠层交错移动", async () => {
        await rollTo(".edge-interlude", 0.77);
        const first = await style(".edge-interlude i", "transform");
        const second = await style(".edge-interlude b", "transform");
        await rollTo(".edge-interlude", 0.32, 6);
        assert.notEqual(await style(".edge-interlude i", "transform"), first);
        assert.notEqual(await style(".edge-interlude b", "transform"), second);
      }, 950);
      await cue("自由探索的斜向遮罩和照片视差", async () => {
        const mask = await style(".lab-image", "clipPath");
        const image = await style(".lab-image img", "transform");
        await rollTo(".idea-section", 0.10);
        assert.notEqual(await style(".lab-image", "clipPath"), mask);
        assert.notEqual(await style(".lab-image img", "transform"), image);
      }, 1150);
      await cue("回落至 Arlo 的流体曲线", () => rollTo(".arlo-band", 0.50), 2300);
    } else {
      await cue("品牌入场，四图按实时时钟播放", async()=>{await send("Page.reload");await until("window.cinemaReady");},500);
      await cue("自动换到开发现场", ()=>until(`${current}==="1"`),1450);
      await cue("自动换到芯片与电路",()=>until(`${current}==="2"`),1150);
      await cue("自动换到机器人控制",()=>until(`${current}==="3"`),1150);
      await cue("第四张自动回到第一张",()=>until(`${current}==="0"`),1150);
      await cue("点击机械臂缩略图",()=>pointer('[data-scene="3"]'),1500);

      await cue("滚轮带动课程图和标题",async()=>{await wheel(500);await wait(380);await wheel(450);},550);
      await cue("试跑归并，观察同键逆序",async()=>{await scrollToPart("#merge-viz");await wait(1100);await pointer('[data-tie="right"]');},700);
      assert.equal(await val("document.querySelector('#merge-metric').textContent"),"2 对");
      await cue("滚动遮罩，照片沿窗口移动",async()=>{
        await scrollToPart(".idea-section");await wait(850);
        const getStyles = "(()=>{const fig=document.querySelector('.lab-image');return [getComputedStyle(fig).clipPath,getComputedStyle(fig.querySelector('img')).transform]})()";
        await wheel(-430); await wait(400); const before=await val(getStyles);
        await wheel(315); await wait(450);const after=await val(getStyles);
        obs.scrollSamples={before,after};assert.notDeepEqual(before,after);
      },550);
      await cue("导航遮罩进入知识中心",()=>routeTo('.masthead nav [href*="knowledge"]',"!!document.querySelector('.book-shelves')"),500);
      await checkImages("knowledge","#library-list img");
      await screenshot("knowledge.png");
      await cue("课程封面悬停", async()=>{
        const book='[data-resource="merge-concepts"]';
        const before=await val(`getComputedStyle(document.querySelector('${book} img')).transform`);
        await pointer(book,false); await wait(260);
        const after=await val(`getComputedStyle(document.querySelector('${book} img')).transform`);
        obs.bookHover={before,after}; assert.notEqual(before,after);
      },450);
      await cue("打开教材及来源档案",async()=>{await pointer('[data-resource="merge-concepts"]');await until("!!document.querySelector('.reader-plate')");},950);
      await cue("从知识点回到原课程",async()=>{
        await click("[data-read-context]");await until("document.querySelector('[data-select=chapter]')?.value==='sorting'");
      },900);
      await cue("沿选读路线查阅知识点",async()=>{
        await pointer('[data-mode="routes"]');await pointer('[data-step-index="0"]');
        assert.equal(await val("document.querySelector('[data-select=course]').value"),"composing");
      },900);
      await cue("进入实验中心",()=>routeTo('.mast [data-nav="experiments"]',"!!document.querySelector('.lab-desk')"),600);
      await until("!!document.querySelector('[data-placement=where]')");
      await screenshot("experiments.png");
      await cue("选一个问题，生成实验建议",async()=>{await pointer('[data-prompt="join"]');await pointer('.desk-submit');},650);
      await cue("查看样本回放",async()=>{await scrollToPart("#lab-list");},1200);
      const historyBefore=await val("Object.keys(localStorage).filter(k=>k.includes('runs:')).map(k=>localStorage[k])");
      await cue("切换条件，查看样本行",async()=>{
        await pointer('[data-placement="where"]');
        assert.equal(await val("document.querySelectorAll('[data-sample=join] tbody tr').length"),1);
        await pointer('[data-placement="on"]');
        assert.equal(await val("document.querySelectorAll('[data-sample=join] tbody tr').length"),3);
      },800);
      await cue("拖动归并步骤",async()=>{
        await pointer('[data-rule="right"]');await pointer('[data-step]');
        const label=await val("document.querySelector('[data-step]').getAttribute('aria-valuetext')");
        assert(label.includes("记录顺序"));
        await send("Input.dispatchKeyEvent",{type:"keyDown",key:"End",code:"End",windowsVirtualKeyCode:35});
        await send("Input.dispatchKeyEvent",{type:"keyUp",key:"End",code:"End",windowsVirtualKeyCode:35});
        assert((await val("document.querySelector('[data-sample=merge] output').textContent")).includes("2 对"));
        assert.deepEqual(await val("Object.keys(localStorage).filter(k=>k.includes('runs:')).map(k=>localStorage[k])"),historyBefore);
      },850);
      await cue("进入 SQL 工作台",async()=>{await pointer('#lab-list [href*="workbench/join"]');await until("!!document.querySelector('.bench-panel')");},800);
      await cue("真实运行双组对照",async()=>{await scrollToPart('[data-run="pair"]');await wait(750);await pointer('[data-run="pair"]');await until("!!document.querySelector('.diagnosis')");},900);
      obs.sqlRowCounts=await val("[...document.querySelectorAll('.comparison tbody')].map(t=>t.rows.length)");
      assert.deepEqual(obs.sqlRowCounts,[3,1]);
      await cue("返回探索首页",()=>routeTo('.mast [data-nav="home"]',"!!document.querySelector('.scene-player')"),850);
    }
    await send("Page.stopScreencast");
    sock.removeEventListener("message", listener);
    await Promise.all(writes);
    const list =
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
    await writeFile(join(dir, "frames.txt"), list);
    const ff = fileURLToPath(
      new URL(
        "../.algoverse-study/ff/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe",
        import.meta.url,
      ),
    );
    const dst = fileURLToPath(
      new URL(`./dist/cinema/media/${motionFilm ? "home-motion.mp4" : "platform-demo.mp4"}`, import.meta.url),
    );
    const credits = JSON.parse(await readFile(new URL("./dist/cinema/media/photos.json",import.meta.url),"utf8")).assets.filter(x=>["frontier.webp","developer.webp","processor.webp","collaboration.webp"].includes(x.file));
    const extra = JSON.parse(await readFile(new URL("./dist/visual-assets/sources.json",import.meta.url),"utf8")).assets;
    credits.push(...extra.map(a=>({...a,sourceUrl:a.source})));
    const attribution = credits.map(x=>[x.title,x.author,x.sourceUrl,x.license,x.licenseUrl,x.changes].join(" | ")).join("\n");
    execFileSync(
      ff,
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
        join(dir, "frames.txt"),
        "-vf",
        "fps=30,format=yuv420p",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-metadata",
        "comment="+attribution,
        "-movflags",
        "+faststart",
        dst,
      ],
      { windowsHide: true },
    );
    evidence.recordedFrames = shots.length;
    if (
      dirname(resolve(dir)) === resolve(tmpdir()) &&
      basename(dir).startsWith("algoverse-cinema-film-")
    )
      await rm(dir, { recursive: true, force: true });
  }
  await go("../index.html#/knowledge");
  await checkImages("knowledge","#library-list img");
  assert(await val(`(() => {
    const image = document.querySelector('.book-shelves img[data-book-medium="cs3-course"]');
    const frame = image.parentElement.getBoundingClientRect();
    const actual = image.getBoundingClientRect();
    return image.currentSrc.endsWith("/cs3-tree-traversal.svg") &&
      getComputedStyle(image).objectFit === "contain" &&
      Math.abs(actual.top - frame.top) < 2 && Math.abs(actual.bottom - frame.bottom) < 2;
  })()`));
  await screenshot("knowledge.png");
  await go("../index.html#/experiments");
  await until("!!document.querySelector('[data-placement=where]')");
  assert.equal(await val("document.querySelectorAll('#lab-directory li a').length"), 2);
  await click('[data-placement="where"]');
  assert.equal(await val("document.querySelectorAll('[data-sample=join] tbody tr').length"), 1);
  await val("document.querySelector('#lab-search').value='归并';document.querySelector('#lab-search').dispatchEvent(new Event('input'))");
  assert.equal(await val("document.querySelectorAll('#lab-directory li a').length"), 1);
  assert.equal(await val("document.querySelectorAll('#lab-list .sample-station').length"), 2);
  assert.equal(await val("document.querySelector('[data-placement=where]').getAttribute('aria-pressed')"), "true");
  await click('#lab-directory li a');
  await until("location.hash==='#/workbench/merge' && !!document.querySelector('.bench-panel')");
  for(const width of [390,320]){
    await size(width,844,true);
    for(const [page,selector] of [["",".hero"],["../index.html#/knowledge",".stacks"],["../index.html#/experiments",".lab-floor"]]){
      await go(page);await until(`!!document.querySelector('${selector}')`);
      assert(await val("document.documentElement.scrollWidth<=innerWidth"),"overflow "+width+" "+page);
      if(width===390) await screenshot("mobile-"+selector.slice(1)+".png");
    }
  }
  await checkHeroLayout(1366, 768);
  await checkHeroLayout(1920, 1080);
  await checkHeroLayout(390, 844, true);
  await checkHeroLayout(320, 568, true);
  await checkHeroLayout(844, 390, true);
  await size(320, 844, true);
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await until(`getComputedStyle(document.querySelector('.course-frame')).clipPath === 'none' &&
    getComputedStyle(document.querySelector('.reveal-line > span')).transform === 'none'`);
  await go(""); await val("window.cinemaReady");
  const still=await val(track);await wait(650);
  assert.equal(await val(track),still);
  assert(await val("!document.querySelector('#toggle-scenes')"));
  await click('[data-scene="2"]');assert.equal(await val("document.querySelector('#hero-media').dataset.liquidIndex"),"2");
  await click("#open-menu");await click('#menu-dialog [href*="knowledge"]');await until("!!document.querySelector('.stacks')");
  const catalogCount=await val("document.querySelectorAll('#library-list a').length");assert.equal(catalogCount,5);
  await val("document.querySelector('#library-search').value='WebAssembly';document.querySelector('#library-search').dispatchEvent(new Event('input'))");
  assert.equal(await val("document.querySelectorAll('#library-list a').length"),1);
  await click("#library-list a");await until("!!document.querySelector('#bookmark')");
  await click("#bookmark");assert.equal(await val("document.querySelector('#bookmark').getAttribute('aria-pressed')"),"true");
  await go("../index.html#/knowledge");
  await click('[data-mode="index"]');
  const pick=async(key,value)=>val(`(()=>{const s=document.querySelector('[data-select=${key}]');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  const disciplines=await val("[...document.querySelector('[data-select=subject]').options].map(s=>s.value).filter(Boolean)");
  for(const subject of disciplines){
    await pick("subject",subject);
    assert(await val("document.querySelector('.point-list a[target=_blank]').href.startsWith('https://')"));
    assert(await val("document.documentElement.scrollWidth<=innerWidth"));
  }
  await pick("subject","structures"); await pick("chapter","trees");
  assert((await val("document.querySelector('.point-list').innerText")).includes("二叉搜索树"));
  await click('[data-mode="routes"]');await pick("route","relate-records");await click('[data-step-index="1"]');
  assert.equal(await val("document.querySelector('[data-picked] a[href*=workbench]').hash"),"#/workbench/join");
  obs.disciplinesChecked=disciplines;obs.mobileWidths=[390,320];
  // Exercise the non-WebGL path in a fresh page before any PIXI initialization.
  await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  const stub=await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      if(String(kind).includes("webgl"))return null;return original.call(this,kind,...args);
    };`});
  await go("");assert.equal(await val("window.cinemaReady"),"static");
  await click('[data-scene="3"]');
  assert.equal(await val("document.querySelector('#hero-media').dataset.liquidIndex"),"3");
  assert(await val("document.querySelector('#hero-media img').getAnimations().length>0"));
  obs.noWebGL="CSS mask and image translate";
  await send("Page.removeScriptToEvaluateOnNewDocument",{identifier:stub.identifier});
  assert.deepEqual(errors, []);
  evidence.exceptions = errors;
  await writeFile(
    join(outDir, "checks.json"),
    JSON.stringify(evidence, null, 2),
  );
  if(process.argv.includes("--film")) await writeFile(new URL("./dist/cinema/media/browser-checks.json",import.meta.url),JSON.stringify(evidence,null,2));
  console.log(
    "PASS: actual carousel clock, 4→1, static brand, catalog and responsive routes. Film includes hover, scroll and navigation measurements.",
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
