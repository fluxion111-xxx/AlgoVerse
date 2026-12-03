import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = "http://localhost:3000";
const filters = process.argv.slice(2);
const browser = await chromium.launch({channel:"chrome",args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const context = await browser.newContext({viewport:{width:1480,height:950}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
await context.addInitScript(()=>{for(const room of ["database","networks","circuits"]) localStorage.setItem("av-beginner-guide/1/"+room,"dismissed");});
async function check(space,id,action) {
  if(filters.length && !filters.includes(id) && !filters.includes(space)) return;
  const page=await context.newPage();page.setDefaultTimeout(12000);
  try {
    await page.goto(base+"/experiments/room/"+space+"/"+id,{waitUntil:"domcontentloaded",timeout:45000});
    const active=page.locator("[data-workbench-active]");
    await active.locator("[data-workspace-switch]:enabled").waitFor();
    const frame=async()=> (await active.locator(".room-surface iframe").elementHandle()).contentFrame();
    await action({active,page,frame});console.log("PASS",id);
  } catch(error) {process.exitCode=1;console.error("FAIL",id,error.message);}
  finally {await page.close();}
}
try {
  for(const [id,lesson] of [["plane-affine","affine"],["curve-interpolation","curve"],["particle-trajectories","particles"]]) {
    await check("graphics",id,async({frame})=>{
      const f=await frame();await f.locator("#render-reading").waitFor();
      const get=()=>f.evaluate(()=>avCameraState().projection);
      const initial=await get();assert.equal(initial.lesson,lesson);
      await f.locator("#time").fill("50");
      if(lesson==="curve"){await f.locator("#parameter").fill("65");assert.equal((await get()).y,65);}
      if(lesson==="affine"){
        await f.locator("#parameter").fill("100");assert.deepEqual((await get()).corner,[42,21]);
        await f.locator("#translation").fill("-20");assert.deepEqual((await get()).corner,[22,21]);
      }
      if(lesson==="particles"){await f.locator("#parameter").fill("0");assert.deepEqual((await get()).lead,[-40,19]);}
      await f.locator("#forward").click();assert.equal(await f.locator("#time").inputValue(),"51");
      await f.locator("#reset").click();assert.deepEqual(await get(),initial);
    });
  }
  await check("graphics","camera-projection",async({frame,page})=>{
    const f=await frame(),canvas=f.locator("#canvas");await f.waitForFunction(()=>window.avCameraState?.().draws===5);
    const bounds=await canvas.boundingBox(),viewport=await f.evaluate(()=>innerWidth);
    assert.ok(bounds.width/viewport>.65 && bounds.width/viewport<.75);
    await page.mouse.move(bounds.x+80,bounds.y+90);await page.mouse.down();await page.mouse.move(bounds.x+200,bounds.y+90);await page.mouse.up();
    assert.notEqual(await f.evaluate(()=>avCameraState().angle),0);
    await page.mouse.wheel(0,120);await f.waitForFunction(()=>Number(document.querySelector("#lessonParameter input").value)>300);
    await f.getByRole("button",{name:"Reset scene"}).click();assert.equal(await f.evaluate(()=>avCameraState().angle),0);
    await f.locator(".shader-source summary").click();assert.match(await f.locator(".shader-source code").innerText(),/gl_Position/);
    await page.setViewportSize({width:390,height:844});await f.waitForFunction(()=>document.querySelector("#uiContainer").getBoundingClientRect().top>=document.querySelector("#canvas").getBoundingClientRect().bottom-1);
    assert.ok(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  });
  await check("circuits","digital-parity",async({frame})=>{
    const f=await frame();await f.waitForFunction(()=>document.body?.dataset.courseProject==="digital-parity");
    const close=f.getByText("Close",{exact:true}).last();if(await close.isVisible())await close.click();
    for(const [i,key] of ["A","B","C"].entries()){
      const p=await f.evaluate(key=>{const n=globalScope.Input.find(e=>e.label===key);return {x:n.x*globalScope.scale+globalScope.ox,y:n.y*globalScope.scale+globalScope.oy};},key);
      await f.locator("#simulationArea").click({position:p,delay:100});
      await f.waitForFunction(v=>globalScope.Output[0].state===v,(i+1)%2);
    }
  });
  await check("programming","python-rebind-mutate",async({page,active})=>{
    const bench=active.locator("[data-program-workbench]");await bench.locator("[data-program-step]").waitFor({timeout:30000});
    await bench.locator(".program-stepper input").fill("4"); await bench.locator("[data-program-references]").waitFor();
    assert.match(await bench.locator(".program-line-now").innerText(),/\S/);
    await bench.getByRole("button",{name:"Rebind",exact:true}).click();
    const response=page.waitForResponse(r=>r.url().endsWith("/api/experiments/program") && r.request().method()==="POST");
    await bench.getByRole("button",{name:/debug/i}).click();
    const run=await(await response).json();assert.equal(run.stdout.trim(),"[1, 2] [9, 2]");
  });
  await check("database","sql-anti-null",async({active})=>{
    const ui=active.locator(".db-inquiry");await ui.getByText("TRUE",{exact:true}).first().waitFor();
    await ui.getByRole("button",{name:"NOT IN · (1, NULL)",exact:true}).click();await ui.locator('[data-decision="null"]').first().waitFor();
    assert.equal(await ui.locator('[data-decision="null"]').count(),2);
    await ui.getByRole("button",{name:"NOT EXISTS · (1, NULL)",exact:true}).click();await ui.locator('[data-decision="true"]').first().waitFor();
    assert.equal(await ui.locator('[data-decision="true"]').count(),2);
  });
  await check("learning","model-regression-surface",async({frame})=>{
    const f=await frame();await f.waitForFunction(()=>document.querySelector("#loss-train")?.textContent.trim());
    assert.equal(await f.locator("#problem").inputValue(),"regression");
    const before=await f.locator("#loss-train").innerText();
    for(let i=0;i<4;i++) await f.locator("#next-step-button").press("Space");
    await f.waitForFunction(prev=>document.querySelector("#loss-train").textContent.trim()!==prev,before);
  });
  await check("events","message-delivery-order",async({active})=>{
    const clock=active.locator("[data-clock-workbench]");const send=clock.getByRole("button",{name:"Deliver",exact:true});
    assert.equal(await send.count(),2);await send.last().click();
    const right=await clock.innerText();await clock.getByRole("button",{name:"Previous",exact:true}).click();await send.first().click();
    assert.notEqual(await clock.innerText(),right);
  });
  await check("git","git-detached-head",async({frame})=>{
    const f=await frame();await f.waitForFunction(()=>window.avGitTree?.()?.commits.C2);
    const before=await f.evaluate(()=>avGitTree().branches.main.target);
    await f.locator('[data-command="detach"]').click();await f.waitForFunction(()=>avGitTree().HEAD.target!=="main");
    await f.locator('[data-command="commit"]').click();await f.waitForFunction(()=>avGitTree().commits.C3);
    await f.locator('[data-command="preserve"]').click();await f.waitForFunction(()=>avGitTree().branches.saved?.target==="C3");
    assert.equal(await f.evaluate(()=>avGitTree().branches.main.target),before);
  });
  await check("compiler","cfg-loop-transfers",async({frame})=>{
    const f=await frame();await f.locator("#analysis-graph .analysis-node").first().waitFor();
    assert.match(await f.locator("#analysis-graph").innerText(),/continue/);
    await f.locator("#analysis-graph .analysis-node").filter({hasText:"break"}).first().click();
    assert.match(await f.evaluate(()=>avParserState().selectedText),/break/);
  });
  await check("structures","topology-indegree",async({frame})=>{
    const f=await frame();await f.waitForFunction(()=>window.currentAlgorithm);
    assert.equal(await f.locator("footer,#about,#help,#faq").count(),0);
    await f.getByText("Do Topological Sort",{exact:true}).click();
    await f.evaluate(()=>currentAlgorithm.animationManager.skipForward());
    assert.ok(await f.evaluate(()=>currentAlgorithm.indegree.every(x=>x===0)));
    const sorted = await f.evaluate(() => {
      const algorithm = currentAlgorithm;
      const order = algorithm.orderID.map(id => Number(algorithm.animationManager.objectManager.Nodes[id].label));
      return new Set(order).size === algorithm.size && algorithm.adjMatrix.every((row, from) =>
        row.every((weight, to) => weight < 0 || order.indexOf(from) < order.indexOf(to)));
    });
    assert.ok(sorted, "The displayed order must respect every directed edge");
    await f.evaluate(()=>avApplyLanguage("zh"));
    assert.equal(await f.evaluate(()=>currentAlgorithm.animationManager.objectManager.statusReport.displayText()),"动画已完成");
  });
  await check("systems","cpu-shortest-preemption",async({frame})=>{
    const f=await frame();await f.locator(".gantt-block").first().waitFor();
    assert.equal(await f.evaluate(()=>lastScheduledInputs.algorithm),"srtf");
    const first=await f.locator("#ganttTrack").innerText();await f.getByText("SJF",{exact:true}).first().click();
    await f.locator("#runBtn").click();
    assert.notEqual(await f.locator("#ganttTrack").innerText(),first);
  });
  await check("networks","net-switch-learning",async({frame})=>{
    const f=await frame();await f.waitForFunction(()=>window.__netsim?.get().st?.scenario?.id==="sw-learning");
    await f.getByTestId("lab-collapse").click();
    const pc=await f.evaluate(()=>{const n=Object.values(__netsim.get().st.nodes).find(n=>n.name==="PC-A");return {x:n.x,y:n.y};});
    await f.getByTestId("canvas").dblclick({position:pc});await f.getByTestId("tab-terminal").click();
    await f.getByTestId("terminal-in").fill("ping -c 2 10.0.0.2");await f.getByTestId("terminal-in").press("Enter");
    await f.getByTestId("popup-close").click();await f.getByTestId("btn-turbo").click();
    await f.waitForFunction(()=>Object.values(__netsim.get().st.nodes).find(n=>n.name==="PC-A").terminal.some(line=>line.includes("bytes from")));
    await f.waitForFunction(() => Object.values(__netsim.get().st.nodes).some(node =>
      new Set(Object.values(node.macTable ?? {}).map(entry => entry.port)).size >= 2));
  });
} finally {await browser.close();}
