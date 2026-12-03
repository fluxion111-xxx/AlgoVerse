import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { checkSequentialCircuit } from "./circuit-sequence.mjs";

const base="http://localhost:3000";
const browser=await chromium.launch({channel:"chrome"});
try {
  for (const id of ["digital-dff-sampling", "digital-counter-wrap"]) {
    const page=await browser.newPage({viewport:{width:1480,height:920}});
    page.setDefaultTimeout(20000);
    await page.context().addCookies([{name:"av-room-language",value:"en",url:base}]);
    try {
      await page.goto(base+"/experiments/room/circuits",{waitUntil:"domcontentloaded",timeout:45000});
      const active=page.locator("[data-workbench-active]");
      await active.locator("[data-workspace-switch]:enabled").click();
      await active.locator("[data-room-library]").click();
      await active.locator(`a[data-task="${id}"]`).click();
      await page.waitForURL(`**/experiments/room/circuits/${id}`);
      const frame=await (await active.locator(".room-surface iframe").elementHandle()).contentFrame();
      await checkSequentialCircuit(frame,id);
      const output=await frame.evaluate(()=>globalScope.Output.map(pin=>({label:pin.label,value:pin.state})));
      await active.getByRole("button",{name:"AI tutor",exact:true}).click();
      await active.getByText("Current observation",{exact:true}).click();
      const observation=active.locator("#room-tutor [data-observation]");
      await observation.filter({hasText:"outputs"}).waitFor();
      const fields=JSON.parse(await observation.innerText());
      assert.deepEqual(JSON.parse(fields.outputs),output);
      assert.equal(JSON.parse(fields.controls).find(pin=>pin.label==="AUTO").value,0);
      console.log(`PASS ${id}: course library, manual edges, automatic clock, observed output, AI state`);
    } catch(error) { console.error(`FAIL ${id}: ${error.message}`);process.exitCode=1; }
    finally { await page.close(); }
  }
} finally { await browser.close(); }
