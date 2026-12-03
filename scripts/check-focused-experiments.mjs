import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const browser = await chromium.launch({channel:"chrome",args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const filters = process.argv.slice(2);
const button = (page,name) => page.getByRole("button",{name,exact:true});
const input = (page,name) => page.getByLabel(name,{exact:true});
const frame = page => page.frameLocator("[data-workbench-active] .room-surface iframe");
const load = (page,url) => page.goto(url,{waitUntil:"domcontentloaded",timeout:90_000});

async function check(room,id,action) {
  if (filters.length && !filters.includes(room) && !filters.includes(id)) return;
  const page = await browser.newPage({viewport:{width:1480,height:930}});
  await page.context().addCookies([{name:"av-room-language",value:"en",url:base}]);
  await page.addInitScript(() => {
    if (window.top !== window) return;
    for (const room of ["programming","database"]) localStorage.setItem("av-beginner-guide/1/"+room,"dismissed");
  });
  await page.route("**/api/experiments/assistant", route=>route.abort());
  page.setDefaultTimeout(35_000);
  const errors = [];
  page.on("pageerror", error=>errors.push(error.message));
  try {
    const url = base+"/experiments/room/"+room+"/"+id;
    await action(page,url);
    assert.deepEqual(errors,[]);
    console.log("PASS",room,id);
  } catch(error) {
    console.error("FAIL",room,id,error.message,errors);
    process.exitCode = 1;
  } finally { await page.close(); }
}

const programs = [
  ["c-values-arithmetic","values","4 3","Divide by 6","3 1"],
  ["python-branch-threshold","flow","pass","One below","retry"],
  ["code-loop-invariant","flow","6","Five iterations","15"],
  ["python-loop-control","flow","4","Stop at 6","13"],
  ["python-row-cells","cells","[[2, 9, 6], [1, 3, 5]]","Change second row","[[2, 4, 6], [1, 9, 5]]"],
  ["c-value-parameter","calls","3 5","Argument 8","8 10"],
  ["code-recursive-stack","calls","6","Depth 5","15"],
  ["python-branch-backtrack","calls","[0, 0]\n[0, 1]\n[1, 0]\n[1, 1]","No adjacent ones","[0, 0]\n[0, 1]\n[1, 0]"],
  ["memory-visualization","references","3","Four recursive steps","10"],
  ["c-stack-heap","references","8","Start at 12","13"],
  ["cpp-copy-constructor","references","copy\n3 8","Bind a reference","8 8"],
];

try {
  for (const [id,view,original,option,updated] of programs) await check("programming",id,async(page,url)=>{
    const response = () => page.waitForResponse(r=>r.url().endsWith("/api/experiments/program") && r.request().method()==="POST",{timeout:95_000});
    const first = response();
    await load(page,url);
    const initial = await (await first).json();
    assert.equal(initial.state,"ok",JSON.stringify(initial));
    assert.equal(initial.stdout.trim(),original);
    const bench = page.locator("[data-program-workbench]");
    await bench.locator(`[data-trace-view="${view}"]`).waitFor();
    const track = bench.getByRole("slider",{name:"Select debug step"});
    let step = initial.steps.findLastIndex(entry=>entry.frames[0]?.variables.some(v=>v.items?.length || (v.target && v.target!=="0x0")));
    if (view === "calls") step = initial.steps.findLastIndex(entry=>entry.frames.length > 1);
    await track.fill(String(Math.max(1,step)));
    assert.match(await bench.locator("[data-program-step]").innerText(),new RegExp(`^${Math.max(1,step)+1} /`));
    assert.equal(await bench.locator(".cm-content").count(),0);
    if (view === "calls") assert.ok(await bench.locator(".program-trace-layout [data-kind=call]").count() > 1);
    if (view === "cells") await bench.locator("[data-trace-cells=top]").waitFor();
    if (view === "references" && id !== "cpp-copy-constructor") await bench.locator("[data-program-references]").waitFor();
    await button(bench,"Rewind").click();
    assert.equal(await track.inputValue(),"0");
    const variant = button(bench,option);
    await variant.click();
    await bench.getByRole("button",{name:option,exact:true,pressed:true}).waitFor();
    const second = response();
    await button(bench,"Run debugger").click();
    const rerun = await second;
    assert.notEqual(rerun.request().postDataJSON().source,(await first).request().postDataJSON().source);
    const result = await rerun.json();
    assert.equal(result.state,"ok",JSON.stringify(result));
    assert.equal(result.stdout.trim(),updated);
  });

  const render = [
    ["render-indexed-mesh","Subdivision","88","triangles"],
    ["render-cull-triangle","Reverse winding",null,"winding"],
    ["render-alpha-composition","Reverse draw order",null,"order"],
    ["render-metal-surface","Roughness","85","roughness"],
    ["render-load-gltf","Hide the roof node",null,"meshes"],
    ["render-bezier-controls","First control point","90","yHalf"],
  ];
  for (const [id,label,value,key] of render) await check("graphics",id,async(page,url)=>{
    await load(page,url);
    const canvas = page.locator(".render-studio canvas"), reading = page.locator(`[data-render-reading="${key}"] dd`);
    await reading.waitFor();
    const before = await reading.innerText();
    const first = await canvas.screenshot();
    if (value) await input(page,label).fill(value);
    else await input(page,label).check();
    assert.notEqual(await reading.innerText(),before);
    assert.notDeepEqual(await canvas.screenshot(),first);
    await button(page,"Reset scene").click();
    assert.equal(await reading.innerText(),before);
    await page.setViewportSize({width:390,height:844});
    const box = await canvas.boundingBox(), sidebar = await page.locator(".render-studio aside").boundingBox();
    assert.ok(box.width < 391 && sidebar.y >= box.y + box.height);
  });

  await check("git","git-cherry-pick-parents",async(page,url)=>{
    await load(page,url);
    const f=frame(page);
    await f.locator("[data-command=cherry]").waitFor();
    const native = page.frames().find(frame=>frame.url().includes("/professional/git/"));
    await native.waitForFunction(()=>{
      const tree=window.avGitTree?.();
      return tree?.branches.topic && tree.commits.C3 && tree.HEAD.target==="main";
    });
    const first = await native.evaluate(()=>avGitTree());
    await f.locator("[data-command=cherry]").click();
    await native.waitForFunction(from=>avGitTree().branches.main.target!==from,first.branches.main.target);
    const next = await native.evaluate(()=>avGitTree());
    assert.equal(next.branches.topic.target,first.branches.topic.target);
    assert.notEqual(next.branches.main.target,next.branches.topic.target);
    assert.deepEqual(next.commits[next.branches.main.target].parents,[first.branches.main.target]);
  });
  await check("events","message-relay-causality",async(page,url)=>{
    await load(page,url);
    await page.locator("[data-workspace-switch]:enabled").waitFor();
    const stage=page.locator("[data-clock-workbench]");
    await stage.getByRole("slider",{name:"Event timeline"}).fill("4");
    await stage.locator("[data-clock-event='1']").press("Enter");
    await stage.locator("[data-clock-event='4']").press("Enter");
    assert.match(await stage.locator("[data-clock-relation]").innerText(),/1 → 4 · Happens before/);
  });
  await check("compiler","parser-switch-fallthrough",async(page,url)=>{
    await load(page,url);
    const f=frame(page);
    await f.locator(".analysis-node[title^=SwitchCase]").first().click();
    assert.match(await f.locator("#analysis-graph").evaluate(()=>avParserState().selectedText),/value \+= 1/);
    await f.locator(".analysis-node[title^=BreakStatement]").first().click();
    assert.match(await f.locator("#analysis-graph").evaluate(()=>avParserState().selectedText),/break/);
    await f.locator("#analysis-graph").evaluate(()=>{
      const model=monaco.editor.getModels()[0];
      model.setValue(model.getValue().replace("case 1: value += 1;","case 1: value += 1; break;"));
    });
    await f.locator(".analysis-node[title^=BreakStatement]").nth(1).waitFor();
  });
  await check("systems","cpu-quantum-tradeoff",async(page,url)=>{
    await load(page,url);
    const f=frame(page);
    await f.locator(".gantt-block").first().waitFor();
    const track=f.locator("#ganttTrack"), before=await track.innerText();
    await f.locator("#quantumInput").fill("1");
    await f.locator("#runBtn").click();
    assert.notEqual(await track.innerText(),before);
    assert.equal(await track.evaluate(()=>lastScheduledInputs.quantum),1);
  });
  await check("structures","trie-prefix-sharing",async(page,url)=>{
    await load(page,url);
    const f=frame(page), chooser=f.locator("#algorithmSelector");
    await chooser.waitFor();
    for (const [action,word] of [["insert","CAR CART"],["delete","CAR"],["find","CART"]]) {
      const selector = await chooser.evaluate((_,key)=>{
        const field=currentAlgorithm[key+"Field"];
        field.dataset.auditInput=key;
        return '[data-audit-input="'+key+'"]';
      },action);
      await f.locator(selector).fill(word);
      await f.locator(selector).press("Enter");
      await chooser.evaluate(()=>currentAlgorithm.animationManager.skipForward());
    }
    assert.match(await chooser.evaluate(()=>{
      const a=currentAlgorithm;
      return a.animationManager.objectManager.Nodes[a.messageID].label;
    }),/found/i);
  });
  await check("database","sql-window-running-total",async(page,url)=>{
    await load(page,url);
    await page.locator("[data-workspace-switch]:enabled").waitFor();
    await page.getByText("PostgreSQL ready",{exact:true}).waitFor();
    await button(page,"SQL query").click();
    await button(page,"Run SQL").click();
    await page.getByRole("columnheader",{name:"each_row",exact:true}).waitFor();
    const cells = await page.getByRole("row").filter({has:page.getByRole("cell",{name:"30",exact:true})}).first().getByRole("cell").allTextContents();
    assert.deepEqual(cells,["1","1","10","10","30"]);
  });
} finally { await browser.close(); }
