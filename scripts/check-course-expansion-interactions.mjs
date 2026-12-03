import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({channel:"chrome"});
const context = await browser.newContext({viewport:{width:1500,height:940}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
const failures = [];
const only = process.argv.slice(2);

async function run(space,id,test) {
  if (only.length && !only.includes(space) && !only.includes(id)) return;
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  let frame;
  try {
    assert.equal((await page.goto(`${base}/experiments/room/${space}/${id}`,{waitUntil:"domcontentloaded",timeout:65000})).status(),200);
    const handle = await page.locator("[data-workbench-active] .room-surface iframe").elementHandle();
    frame = await handle.contentFrame();
    await test(frame);
    console.log("PASS",id);
  } catch (error) {
    failures.push(id);
    const observed = space === "events" && frame ? await frame.evaluate(()=>window.state?.current.servers.map(node=>({id:node.id,state:node.state,term:node.term,log:node.log,commit:node.commitIndex}))).catch(()=>undefined) : undefined;
    console.error("FAIL",id,error.message,error.stack?.split("\n").find(line=>line.includes("check-course-expansion-interactions")),observed);
  }
  finally { await page.close(); }
}
const button = (frame,key) => frame.locator(`[data-command="${key}"]`);
async function edit(frame,from,to) {
  await frame.evaluate(([before,after])=>{
    const model = monaco.editor.getModels()[0];
    model.setValue(model.getValue().replace(before,after));
  },[from,to]);
}
async function train(frame) {
  const previous = await frame.locator("#loss-train").innerText();
  for (let index=0;index<5;index++) await frame.locator("#next-step-button").press("Space");
  await frame.waitForFunction(value=>document.getElementById("loss-train").textContent.trim()!==value.trim(),previous);
  assert.ok(Number((await frame.locator("#iter-number").innerText()).replaceAll(",","")) >= 5);
}
try {
  await run("git","git-two-parent-selectors",async frame=>{
    const merge = await frame.waitForFunction(()=>{
      try {
        const tree = window.avGitTree?.();
        const tip = tree?.commits[tree.branches.main.target];
        return tip?.parents.length===2 ? tip.parents : null;
      } catch { return null; }
    }).then(handle=>handle.jsonValue());
    await button(frame,"first").click();
    await button(frame,"second").click();
    await frame.waitForFunction(([first,second])=>{
      const {branches} = avGitTree();
      return branches.first?.target===first && branches.second?.target===second;
    },merge);
  });
  await run("git","git-reset-saved-ref",async frame=>{
    await frame.waitForFunction(()=>{
      try { return Boolean(window.avGitTree?.()?.commits.C3); }
      catch { return false; }
    });
    const prior = await frame.evaluate(()=>avGitTree().branches.main.target);
    await button(frame,"rescue").click();
    await frame.waitForFunction(id=>avGitTree().branches.rescue?.target===id,prior);
    await button(frame,"reset").click();
    await frame.waitForFunction(id=>avGitTree().branches.main.target!==id,prior);
    assert.equal(await frame.evaluate(()=>avGitTree().branches.rescue.target),prior);
    await button(frame,"restore").click();
    await frame.waitForFunction(id=>avGitTree().branches.main.target===id,prior);
  });
  await run("systems","cpu-static-priority-starvation",async frame=>{
    await frame.waitForFunction(()=>lastResult?.segments.some(segment=>segment.name==="P2" && segment.start===12));
    await frame.locator('input[data-id="2"][data-field="priority"]').fill("1");
    await frame.locator("#runBtn").click();
    await frame.waitForFunction(()=>lastResult.segments.some(segment=>segment.name==="P2" && segment.start===3));
    await frame.locator("#ganttTrack .gantt-block").first().waitFor();
  });
  await run("systems","cpu-foreground-preempts",async frame=>{
    await frame.waitForFunction(()=>lastResult?.segments.some(segment=>segment.name==="P1" && segment.end===2));
    await frame.locator('[data-id="2"][data-field="queue"]').selectOption("1");
    await frame.locator("#runBtn").click();
    await frame.waitForFunction(()=>lastResult.segments.some(segment=>segment.name==="P1" && segment.end===3));
    await frame.locator("#ganttTrack .gantt-block").first().waitFor();
  });
  await run("compiler","parser-short-circuit-edges",async frame=>{
    await frame.getByRole("button",{name:/items.length > 0/}).waitFor();
    const before = await frame.evaluate(()=>avParserState().analysis);
    await edit(frame," && "," || ");
    await frame.waitForFunction(previous=>avParserState().analysis!==previous,before);
    await frame.getByRole("button",{name:/items.length > 0/}).click();
    assert.match(await frame.evaluate(()=>avParserState().selectedText),/items.length/);
  });
  await run("compiler","parser-unreachable-return",async frame=>{
    await frame.getByRole("button",{name:/return 0/}).waitFor();
    assert.equal(await frame.getByRole("button",{name:/value = 100/}).count(),0);
    await edit(frame,"return 0;\n    value = 100;","value = 100;\n    return 0;");
    await frame.getByRole("button",{name:/value = 100/}).waitFor();
  });
  await run("learning","train-xor-cross-feature",async frame=>{
    assert.equal(await frame.locator("#activations").inputValue(),"linear");
    const product = frame.locator("#canvas-xTimesY");
    await product.waitFor();
    await train(frame);
    await product.click();
    await frame.waitForFunction(()=>new URLSearchParams(location.hash.slice(1)).get("xTimesY")==="true");
    await train(frame);
  });
  await run("learning","train-l1-l2-weights",async frame=>{
    const regularization = frame.locator("#regularizations");
    assert.equal(await regularization.inputValue(),"L1");
    await train(frame);
    await regularization.selectOption("L2");
    await frame.locator("#reset-button").click();
    await train(frame);
    assert.equal(await regularization.inputValue(),"L2");
  });
  await run("events","raft-conflicting-suffix",async frame=>{
    const action = key=>frame.locator(`[data-raft-action="${key}"]`);
    await action("lose").click();
    await frame.waitForFunction(()=>state.current.servers.filter(node=>node.state==="stopped").length===4);
    await action("request").click();
    await frame.waitForFunction(()=>state.current.servers.some(node=>node.state==="leader" && node.log.length===1 && node.commitIndex===0));
    const original = await frame.evaluate(()=>{
      const node=state.current.servers.find(server=>server.state==="leader");
      return {id:node.id,term:node.term,index:node.log.length-1};
    });
    await action("elect").click();
    await frame.waitForFunction(({term})=>state.current.servers.some(node=>node.state==="leader" && node.term>term),original);
    await action("request").click();
    await action("rejoin").click();
    await frame.waitForFunction(({id,term,index})=>state.current.servers.some(node=>node.id===id && node.commitIndex>index && node.log[index]?.term>term),original);
  });
  assert.deepEqual(failures,[]);
} finally { await browser.close(); }
