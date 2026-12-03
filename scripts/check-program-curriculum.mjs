import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { chromium } from "playwright-core";

registerHooks({resolve(id, context, next) {
  if (id.startsWith(".") && !/\.\w+$/.test(id)) return next(id + ".ts",context);
  return next(id,context);
}});
const { nativePrograms, tracedExercise } = await import("../src/lib/experiments/nativePrograms.ts");
const base = "http://localhost:3000";
const only = process.argv.slice(2);
const expected = {
  "cpp-swap-bindings":["8 3","3 8"],
  "python-three-way-branch":["hold","cool"],
  "python-array-sum":["14","21"],
  "python-nested-loop-grid":["[[1, 2, 3], [2, 4, 6]]","[[1, 2, 3, 4], [2, 4, 6, 8]]"],
  "python-factorial-return":["24","1"],
  "c-array-pointer":["11","37"],
};
const browser = await chromium.launch({channel:"chrome"});
const context = await browser.newContext({viewport:{width:1470,height:930}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
await context.addInitScript(() => {
  if (window===top) localStorage.setItem("av-beginner-guide/1/programming","dismissed");
});
await context.route("**/api/experiments/assistant", route => route.abort());

function waitRun(page) {
  return page.waitForResponse(response => response.url() === base+"/api/experiments/program" && response.request().method()==="POST",{timeout:60_000});
}
const button=(scope,name)=>scope.getByRole("button",{name,exact:true});

async function run(meta) {
  const page = await context.newPage();
  page.setDefaultTimeout(35_000);
  try {
    const exercise=tracedExercise(meta.id);
    const initial=waitRun(page);
    await page.goto(base+"/experiments/room/programming/"+meta.id,{waitUntil:"domcontentloaded",timeout:70_000});
    const first=await (await initial).json();
    assert.equal(first.state,"ok",JSON.stringify(first).slice(-600));
    const bench=page.locator("[data-program-workbench]");
    const range=bench.getByRole("slider",{name:"Select debug step"});
    const step=async value => {
      await range.fill(String(value));
      assert.match(await bench.locator("[data-program-step]").innerText(),new RegExp("^"+(value+1)+" / "));
    };
    await range.waitFor();
    assert.equal(await bench.locator(".cm-content").count(),0);
    assert.equal(await range.inputValue(),"0");
    await button(bench,"Next step").click();
    assert.equal(await range.inputValue(),"1");
    await button(bench,"Previous step").click();
    assert.equal(await range.inputValue(),"0");
    await bench.getByRole("combobox",{name:"Playback speed"}).selectOption("4");
    await button(bench,"Auto play").click();
    await page.waitForFunction(()=>Number(document.querySelector(".program-stepper input")?.value)>0);
    if(await button(bench,"Pause").isVisible()) await button(bench,"Pause").click();
    await button(bench,"Rewind").click();
    assert.equal(await range.inputValue(),"0");
    for(const id of ["python-array-sum","python-nested-loop-grid","c-array-pointer"].filter(id=>id===meta.id)) {
      const access=first.steps.findIndex(entry=>exercise.variants[0].source.split("\n")[entry.line-1]?.includes(
        id==="python-array-sum"?"current =":id==="c-array-pointer"?"value = *cursor":"grid[row][col]"));
      assert.ok(access>=0);
      await step(access);
      await bench.locator(".trace-cell-row li[data-target=true]").first().waitFor();
    }
    if(meta.id==="python-factorial-return") {
      await step(first.steps.findLastIndex(entry=>entry.frames.length>2));
      assert.ok(await bench.locator("[data-kind=call]").count()>=3);
      await bench.locator("[data-kind=call]").first().click();
      assert.equal(await range.inputValue(),"0");
    }
    if(meta.id==="c-stack-heap") {
      const free=exercise.variants[0].source.split("\n").findIndex(line=>line.includes("free("))+1;
      await step(first.steps.findIndex(entry=>entry.line===free));
      await bench.locator("[data-heap-phase=allocated]").waitFor();
      await step(first.steps.findIndex(entry=>entry.line===free+1));
      await bench.locator("[data-heap-phase=released]").waitFor();
    }
    await button(bench,"Source and input").click();
    await bench.locator(".cm-content").waitFor();
    await button(bench,"Source and input").click();
    const variant=exercise.variants[1];
    await button(bench,variant.label[1]).click();
    await bench.getByRole("button",{name:variant.label[1],exact:true,pressed:true}).waitFor();
    const alternate=waitRun(page);
    await button(bench,"Run debugger").click();
    const response=await alternate;
    assert.equal(response.request().postDataJSON().source,variant.source);
    const second=await response.json();
    assert.equal(second.state,"ok",JSON.stringify(second).slice(-600));
    if(expected[meta.id]) assert.deepEqual([first.stdout.trim(),second.stdout.trim()],expected[meta.id]);
    await bench.locator(".trace-board").waitFor();
    console.log("PASS",meta.id,first.steps.length,second.steps.length);
  } catch(error) {
    console.error("FAIL",meta.id,error.message);
    process.exitCode=1;
  } finally { await page.close(); }
}

try {
  for (const meta of nativePrograms) {
    if (only.length && !only.includes(meta.id) && !(only.includes("new") && meta.id in expected)) continue;
    await run(meta);
  }
  if (!only.length || only.includes("code-lexical-scope")) {
    const page=await context.newPage();
    try {
      await page.goto(base+"/experiments/room/programming/code-lexical-scope",{waitUntil:"domcontentloaded"});
      const replay=page.frameLocator(".room-surface iframe");
      await button(replay,"Recorded example").count();
      await replay.locator("#jmpStepFwd").click();
      await replay.locator("#jmpStepBack").click();
      await replay.locator("#replay-play").click();
      const inside=page.frames().find(frame=>frame.url().includes("/execution-lab/"));
      await inside.waitForFunction(()=>avExecutionState().step>=1);
      await replay.locator("#replay-reset").click();
      assert.equal(await inside.evaluate(()=>avExecutionState().step),0);
      await replay.locator("#replay-source").click();
      await replay.locator("#pyCodeOutputDiv").waitFor();
      await replay.locator("#input").selectOption("5");
      await inside.waitForFunction(()=>avExecutionState().input==="5" && avExecutionState().status==="ready");
      await replay.locator("#jmpLastInstr").click();
      assert.equal(await inside.evaluate(()=>avExecutionState().globals.result),20);
      console.log("PASS code-lexical-scope · recorded trace, replay and source toggle");
    } catch(error) {
      console.error("FAIL code-lexical-scope",error.message);
      process.exitCode=1;
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
