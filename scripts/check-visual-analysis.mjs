import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const context = await browser.newContext({ viewport: { width: 1420, height: 880 } });
  await context.addCookies([{ name: "av-room-language", value: "en", url: base }]);
  const page = await context.newPage();
  const active = page.locator("[data-workbench-active]");
  async function open(room) {
    await page.goto(base + "/experiments/room/" + room, { waitUntil: "domcontentloaded", timeout: 60000 });
    await active.locator("[data-workspace-switch]:enabled").waitFor();
    const element = await active.locator(".room-surface iframe").elementHandle();
    return element.contentFrame();
  }
  const parser = await open("compiler/syntax-operator-tree");
  await parser.locator(".analysis-node").first().waitFor();
  await parser.locator("#flow-view").click();
  await parser.locator("#flow-example").click();
  await parser.waitForFunction(() => window.avParserState().analysis.includes("True"));
  assert.match(await parser.locator("#flow-scope option:checked").textContent(), /sum/);
  assert.equal(await parser.locator(".analysis-flow svg text").count(), 2);
  await parser.locator("#calls-view").click();
  assert.match(await parser.evaluate(() => window.avParserState().analysis), /〈main〉 → sum; sum → sum/);
  await parser.locator(".analysis-call").last().getByRole("button").last().click();
  assert.equal(await parser.evaluate(() => window.avParserState().selectedText), "sum(n - 1)");
  await parser.locator(".monaco-editor textarea").focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("function stop(x) { while (x > 0) { if (x === 2) break; x--; } return x; }");
  await parser.waitForFunction(() => window.avParsedVersion === window.monaco.editor.getModels()[0].getVersionId());
  await parser.locator("#flow-view").click();
  await parser.locator("#flow-scope").selectOption("1");
  assert.match(await parser.locator(".analysis-flow").innerText(), /break/);
  console.log("PASS source flow paths, recursive call sites, code selection and live edits");

  const camera = await open("graphics/camera-projection");
  await camera.locator("#surface-tools summary").click();
  await camera.locator("#surface-mode").selectOption("1");
  await camera.locator("#pin-render").click();
  async function image() {
    return camera.evaluate(() => document.querySelector("#baseline-canvas").toDataURL());
  }
  const matte = await image();
  await camera.locator("#surface-mode").selectOption("2");
  await camera.locator("#light-angle").fill("98");
  await camera.locator("#object-angle").fill("24");
  await camera.locator("#planar-shadow").check();
  const state = await camera.evaluate(() => window.avCameraState());
  assert.equal(state.baseline.surface.mode, "matte");
  assert.deepEqual(state.surface, { mode: "checker", light: 98, rotation: 24, shadow: true });
  assert.equal(state.draws, 10);
  assert.equal(await image(), matte);
  await camera.locator("#pin-render").click();
  assert.notEqual(await image(), matte, "rendered pixels must change after editing the scene");
  await camera.locator("#clear-render").click();
  assert.equal(await camera.locator("#baseline-view").isVisible(), false);
  console.log("PASS WebGL material, light, transform, projected shadow and framebuffer comparison");

  await page.goto(base + "/experiments/room/events/message-concurrency", { waitUntil: "domcontentloaded" });
  await active.locator("[data-workspace-switch]:enabled").waitFor();
  const clock = active.locator("[data-clock-workbench]");
  await clock.getByLabel("Node count").selectOption("5");
  await clock.getByLabel("Sender").selectOption("4");
  await clock.getByLabel("Receiver").selectOption("3");
  await clock.getByRole("button", {name:"Send",exact:true}).click();
  await clock.getByRole("button", {name:"Deliver",exact:true}).click();
  assert.match(await clock.locator(".clock-lane").nth(3).innerText(), /\[0, 0, 0, 1, 1\]/);
  const choices = await clock.getByLabel("Node count").evaluate(select => [...select.options].map(option => [option.value, option.disabled]));
  assert.deepEqual(choices, [["2",true],["3",true],["4",true],["5",false],["6",false]]);
  await clock.getByRole("button", {name:"Previous",exact:true}).click();
  await clock.getByRole("button", {name:"Deliver",exact:true}).waitFor();
  console.log("PASS five-node causal delivery and rewind");
  for (const [id,mode] of [["cfg-branch-exits","flow"],["js-recursive-call-sites","calls"]]) {
    const frame = await open("compiler/" + id);
    await frame.waitForFunction(view=>window.avParserState?.().analysis.startsWith(view+" ") && document.querySelector("#analysis-graph .analysis-node"), mode);
    await active.locator("[data-guide-launch]").click();
    const guide = active.getByRole("region",{name:"Observation guide"});
    await guide.getByRole("button",{name:"Next",exact:true}).click();
    await guide.getByRole("button",{name:"Ask about this step"}).click();
    await page.waitForFunction(() => document.querySelector("[data-workbench-active] #room-tutor textarea")?.value.includes("Based on my current experiment"));
    console.log("PASS",id,"deep link and editable guide prompt");
  }
  const lighting = await open("graphics/render-diffuse-normals");
  await lighting.locator("#light-angle").waitFor({state:"visible"});
  await lighting.locator("#pin-render").click();
  await lighting.locator("#light-angle").fill("-55");
  assert.equal(await lighting.evaluate(()=>avCameraState().baseline.surface.light),35);
  const sun = await lighting.locator("#canvas").screenshot();
  await lighting.locator("#light-type").selectOption("point");
  await lighting.locator("#planar-shadow").check();
  assert.equal(await lighting.evaluate(()=>avCameraState().surface.lightType),"point");
  assert.notDeepEqual(await lighting.locator("#canvas").screenshot(),sun);
  console.log("PASS render-diffuse-normals preset and light comparison");

  for (const [id,action] of [["git-merge-parentage","merge"],["git-rebase-ancestry","rebase"],["git-revert-public-history","revert"]]) {
    const f = await open("git/"+id);
    await f.waitForFunction(type=>{
      const g = window.avGitTree?.();
      if (!g) return false;
      if (type==="revert") return !!g.commits.C2;
      return g.branches.topic && g.branches.main.target!==g.branches.topic.target && !!g.commits.C3 && g.HEAD.target===(type==="merge"?"main":"topic");
    },action,{timeout:25000});
    const before = await f.evaluate(()=>avGitTree());
    const tip = action==="rebase"?"topic":"main";
    const previous = before.branches[tip].target;
    await f.locator('[data-command="'+action+'"]').click();
    await f.waitForFunction(({tip,previous})=>avGitTree().branches[tip].target!==previous,{tip,previous});
    const after = await f.evaluate(()=>avGitTree());
    const target = after.branches[tip].target;
    const parents = after.commits[target].parents;
    assert.ok(after.commits[previous], "original object stays in history");
    if (action==="merge") assert.deepEqual(parents,[previous,before.branches.topic.target]);
    if (action==="rebase") assert.deepEqual(parents,[before.branches.main.target]);
    if (action==="revert") assert.deepEqual(parents,[previous]);
    console.log("PASS",id,previous,"→",target,parents);
  }
  await page.goto(base+"/experiments/room/systems/wait-cycle",{waitUntil:"domcontentloaded"});
  await active.locator("[data-workspace-switch]:enabled").waitFor();
  const wait=active.locator("[data-wait-graph]");
  assert.match(await wait.locator("[data-wait-metrics]").innerText(),/In cycle 3 .*Dependent 1/);
  await wait.locator("[data-wait-node='2']").click();
  await wait.locator("[data-wait-node='0']").press("Enter");
  assert.match(await wait.locator("[data-wait-metrics]").innerText(),/In cycle 0 .*Dependent 0/);
  await page.goto(base+"/experiments/room/systems/disk-scheduling",{waitUntil:"domcontentloaded"});
  await active.locator("[data-workspace-switch]:enabled").waitFor();
  const disk=active.locator("[data-disk-graph]");
  assert.match(await disk.locator("[data-seek-metrics]").innerText(),/FCFS 640 · SSTF 236/);
  await disk.getByLabel("Service progress").fill("8");
  assert.equal(await disk.locator("[data-seek-path=FCFS] circle").count(),9);
  await disk.getByRole("button",{name:"Append request"}).click();
  assert.match(await disk.locator("[data-seek-metrics]").innerText(),/FCFS 668/);
  console.log("PASS wait-for graph editing, seek costs and editable disk queue");
} finally {
  await browser.close();
}
