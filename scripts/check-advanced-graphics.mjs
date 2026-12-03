import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const room = `${base}/experiments/room/graphics`;
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: { width: 1460, height: 940 } });
await context.addCookies([{ name: "av-room-language", value: "en", url: base }]);
await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());

const tests = [
  ["render-shadow-maps", "Light elevation (°)", "74", "incidence"],
  ["render-pbr-clearcoat", "Coat strength", "0", "clearcoat"],
  ["render-particle-emitter-3d", "Cone half angle (°)", "62", "cone", "timeline"],
  ["render-noise-terrain", "Relief amplitude", "3.4", "peak"],
  ["render-water-reflection", "Reflection distortion", "12", "distortion", "timeline"],
  ["render-skeletal-blend", "Bend clip weight", "0.93", "elbow", "timeline"],
  ["render-shader-displacement", "Displacement amplitude", "0", "amplitude", "timeline"],
  ["render-bloom-threshold", "Luminance threshold", "2.8", "threshold"],
  ["render-cube-reflection", "Object azimuth (°)", "-95", "capturedAngle"],
  ["render-instanced-grid", "Draw objects separately", true, "calls"],
  ["render-hdr-exposure", "Exposure", "2.3", "exposure"],
];
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const exact = value => new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
const only = process.argv.slice(2);

async function check(id, perform) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (/WebGLProgram.*error|No target node found|FRAMEBUFFER_INCOMPLETE|gl\.INVALID/i.test(message.text())) errors.push(message.text());
  });
  try {
    await page.goto(`${room}${id ? `/${id}` : "?mode=explore"}`, {waitUntil:"domcontentloaded",timeout:90_000});
    const bench = page.locator("[data-workbench-active] [data-render-advanced]");
    await bench.locator("[data-render-reading]").first().waitFor({timeout:40_000});
    await perform(page,bench);
    assert.deepEqual(errors,[]);
    console.log("PASS",id || "free studio and two catalog groups");
  } catch (error) {
    process.exitCode = 1;
    console.error("FAIL",id,error.message,errors);
  } finally { await page.close(); }
}

try {
  for (const [id,label,value,key,timeline] of tests) {
    if (only.length && !only.includes(id)) continue;
    await check(id,async(page,bench) => {
    const canvas = bench.locator("canvas");
    const reading = bench.locator(`[data-render-reading="${key}"] dd`);
    const before = await reading.innerText();
    const first = await canvas.screenshot();
    const field = bench.getByRole(value === true ? "checkbox" : "slider", {name:label,exact:true});
    if (value === true) await field.check();
    else await field.fill(value);
    await reading.filter({hasNotText: exact(before)}).waitFor();
    assert.notEqual(await reading.innerText(),before);
    if (id === "render-instanced-grid") {
      assert.equal(before,"1");
      assert.equal(await reading.innerText(),"100");
    } else assert.notDeepEqual(await canvas.screenshot(),first,"The control must change the rendered canvas");
    if (id === "render-cube-reflection") {
      await bench.getByRole("checkbox", {name:"Freeze environment capture",exact:true}).check();
      await field.fill("70");
      await bench.locator('[data-render-reading="liveObject"] dd').filter({hasText:"70"}).waitFor();
      assert.equal(await reading.innerText(),"-95");
    }
    if (timeline) {
      const time = bench.getByRole("slider", {name:"Timeline",exact:true});
      const original = await time.inputValue();
      await button(bench,"Play").click();
      await page.waitForFunction(original => Number(document.querySelector(".render-time-controls input").value) > Number(original) + .12,original);
      await button(bench,"Pause").click();
      await time.fill("2.5");
      await page.waitForFunction(() => document.querySelector(".render-time-controls output").textContent === "2.50 s");
    }
    await button(bench,"Reset scene").click();
    await reading.filter({hasText:exact(before)}).waitFor();
    assert.equal(await reading.innerText(),before);
    await button(bench,"Pin comparison frame").click();
    const frame = bench.getByRole("img", {name:"Pinned comparison frame"});
    await frame.waitFor();
    await page.waitForFunction(() => {
      const image = document.querySelector("[data-workbench-active] .render-live-comparison img");
      return image?.complete && image.naturalWidth > 0;
    });
    await button(bench,"Clear baseline").click();
    await frame.waitFor({state:"detached"});
    });
  }

  if (!only.length || only.includes("free")) await check("", async(page,bench) => {
    const canvas = bench.locator("canvas");
    const initial = await canvas.screenshot();
    await bench.getByRole("combobox", {name:"Model",exact:true}).selectOption("cube");
    await bench.locator('[data-render-reading="triangles"] dd').filter({hasText:"192"}).waitFor();
    await bench.getByRole("combobox", {name:"Light",exact:true}).selectOption("spot");
    await bench.getByRole("combobox", {name:"Material",exact:true}).selectOption("metal");
    await bench.locator('[data-render-reading="metalness"] dd').filter({hasText:"1"}).waitFor();
    await bench.getByRole("combobox", {name:"Projection",exact:true}).selectOption("orthographic");
    assert.notDeepEqual(await canvas.screenshot(),initial);
    const active = page.locator("[data-workbench-active]");
    await active.locator("[data-workspace-switch]").click();
    await active.locator("[data-room-library]").click();
    const headings = await active.locator(".room-library-track").allTextContents();
    assert.deepEqual(headings,["Rendering principles 14","Intermediate rendering 13","Advanced rendering 10"]);
    assert.equal(await active.locator("[data-task]").count(),37);
    await active.locator('[data-task="render-noise-terrain"]').click();
    await active.locator('[data-render-advanced="terrain"] canvas').waitFor();
    await button(active,"Previous experiment").click();
    await active.locator('[data-render-advanced="free"] canvas').waitFor();
    assert.equal(await bench.getByRole("combobox", {name:"Model",exact:true}).inputValue(),"cube");
    await active.locator("[data-room-settings]").click();
    await active.getByRole("combobox", {name:"Language / 语言",exact:true}).selectOption("zh");
    await bench.getByRole("heading", {name:"自由渲染工作台",exact:true}).waitFor();
    await page.setViewportSize({width:390,height:844});
    const box = await canvas.boundingBox(), aside = await bench.locator("aside").boundingBox();
    assert.ok(box.width < 391 && aside.y > box.y + box.height);
    await button(bench,"重置场景").click();
    assert.equal(await bench.getByRole("combobox", {name:"模型",exact:true}).inputValue(),"knot");
  });
} finally { await browser.close(); }
