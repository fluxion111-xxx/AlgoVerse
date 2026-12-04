import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

registerHooks({resolve(id,context,next) {
  if (id.startsWith("@/")) return next(pathToFileURL(resolve("src",id.slice(2)+".ts")).href,context);
  if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id+".ts",context);
  return next(id,context);
}});
const { labSpaces } = await import("../src/lib/labSpaces.ts");
const { labDirectory } = await import("../src/lib/experimentCatalog.ts");
const { nativeLessons } = await import("../src/app/experiments/professional.ts");
const { labCaseLevel } = await import("../src/lib/experiments/labCaseLevel.ts");
const base = process.env.ALGOVERSE_TEST_SITE || "http://localhost:3000";
assert.match(base, /^http:\/\/localhost:\d+$/);
const args = process.argv.slice(2);
const browser = await chromium.launch({channel:"chrome",args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const context = await browser.newContext({viewport:{width:1440,height:900}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
const failures = [];
const frameSurface = {
  circuits:"#simulationArea", networks:"[data-testid=canvas]", learning:"#loss-train", graphics:"canvas",
  git:"#commandTextField", compiler:"#flow-scope", systems:"#ganttTrack", events:"#raft-case",
  structures:"#canvas", programming:"#pyCodeOutputDiv",
};

async function inspect(item) {
  const start = performance.now();
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  try {
    const res = await page.goto(base+item.route,{waitUntil:"domcontentloaded",timeout:60000});
    assert.equal(res.status(),200);
    const active = page.locator("[data-workbench-active]");
    await active.locator("[data-workspace-switch]:enabled").waitFor();
    const surface = active.locator(".room-surface");
    if (nativeLessons[item.id].path) {
      const iframe = surface.locator("iframe").first();
      await iframe.waitFor();
      const frame = await (await iframe.elementHandle()).contentFrame();
      const path = new URL(nativeLessons[item.id].path,base+"/professional/");
      await frame.waitForURL(url => url.pathname === path.pathname &&
        [...path.searchParams].every(([key, value]) => key === "locale" || url.searchParams.get(key) === value));
      if (item.space === "circuits") await frame.waitForFunction(lesson=>document.body?.dataset.courseProject===lesson,item.id);
      else if (item.space === "networks") await frame.waitForFunction(activity=>window.__netsim?.get().st?.scenario?.id === activity,path.searchParams.get("activity"));
      else await frame.locator(frameSurface[item.space]).first().waitFor({state:"attached"});
    } else if (item.space === "database") await active.locator(".db-engine-status").filter({hasText:/已连接|就绪|ready/i}).waitFor();
    else if (item.space === "programming") await active.locator("[data-program-step]").waitFor();
    else if (item.space === "graphics") await surface.locator("canvas").waitFor();
    else await surface.locator(":scope > *").first().waitFor();
    assert.equal(new URL(page.url()).pathname,item.route);
    console.log('PASS', item.id, JSON.stringify({room:item.space, mountMs:Math.round(performance.now()-start)}));
    return true;
  } catch (error) {
    failures.push(item.id);
    console.error("FAIL",item.id,error.message.split("\n")[0]);
    return false;
  } finally { await page.close(); }
}

async function inspectLibrary(room,cases) {
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  try {
    await page.goto(`${base}/experiments/room/${room.id}`,{waitUntil:"domcontentloaded",timeout:60000});
    const active = page.locator("[data-workbench-active]");
    await active.locator("[data-workspace-switch]:enabled").click();
    const library = active.locator("[data-room-library]");
    await library.waitFor();
    await library.press("Enter");
    const menu = active.locator(".room-library");
    await menu.waitFor();
    const ids = () => menu.locator("[data-task]").evaluateAll(nodes=>nodes.map(node=>node.dataset.task).sort());
    assert.deepEqual(await ids(),cases.map(item=>item.id).sort());
    for (const level of ["入门","基础","进阶","高级"]) {
      await menu.getByLabel("Difficulty").selectOption(level);
      const expected = cases.filter(item=>labCaseLevel(item.space,item.id,item.topics[0]?.topic.teaching?.difficulty ?? item.topics[0]?.topic.difficulty)===level).map(item=>item.id).sort();
      await menu.locator("output").filter({hasText:new RegExp(`^${expected.length} / ${cases.length}$`)}).waitFor();
      assert.deepEqual(await ids(),expected);
    }
    console.log(room.id,"four difficulty filters and complete catalog");
  } catch (error) {
    failures.push(room.id+"-library");
    console.error("FAIL",room.id,error.message);
  } finally { await page.close(); }
}

try {
  if (args[0]==="--cases") {
    for (const id of args.slice(1)) {
      const item=labDirectory.find(entry=>entry.id===id);
      assert.ok(item,"Unknown course "+id);
      await inspect(item);
    }
  }
  const capstone=args.includes("--capstone"), representative=args.includes("--representative");
  const rooms=args.filter(arg=>arg!=="--capstone" && arg!=="--representative");
  for (const room of labSpaces) {
    if (rooms.length && !rooms.includes(room.id)) continue;
    const cases = labDirectory.filter(item=>item.space===room.id);
    await inspectLibrary(room,cases);
    if (process.env.AV_AUDIT_LIBRARY_ONLY === "1") continue;
    const targets=representative?cases.slice(0,1):capstone?cases.filter(c=>/(^cap-|-cap-)/.test(c.id)):cases;
    let passed = 0;
    for (let index=0;index<targets.length;index+=2) {
      const results = await Promise.all(targets.slice(index,index+2).map(inspect));
      passed += results.filter(Boolean).length;
    }
    console.log(room.id,passed+"/"+targets.length,"browser routes and workspace mounts");
  }
  assert.deepEqual(failures,[]);
} finally { await browser.close(); }
