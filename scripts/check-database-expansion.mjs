import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const expectations = {
  "sql-cte-materialization": [/CTE Scan/i, /Index Scan/i],
  "sql-correlated-top-one": [/Nested Loop/i, /Unique/i],
  "sql-aggregate-before-join": [/Aggregate/i, /Aggregate/i],
  "sql-topn-sort": [/top[- ]N heapsort/i, /quicksort/i],
  "sql-sargable-range":[/Seq Scan/i,/Index.*Scan/i],
  "sql-semi-join-fanout":[/Aggregate|Unique/i,/Semi Join|Inner Join|Aggregate/i],
  "sql-join-strategy":[/Join|Nested Loop/i,/Nested Loop/i],
  "sql-union-set-work":[/Aggregate|Unique/i,/Append/i],
  "sql-grouping-sets-plan":[/Aggregate/i,/Append/i],
  "sql-window-one-sort":[/WindowAgg/i,/WindowAgg/i],
  "sql-offset-keyset":[/Index.*Scan/i,/Index.*Scan/i],
  "sql-recursive-cycle":[/Recursive Union/i,/Recursive Union/i],
  "sql-ordered-aggregate":[/Aggregate/i,/Aggregate/i],
  "sql-lateral-ordinality":[/Function Scan/i,/Function Scan/i],
};
const browser = await chromium.launch({channel:"chrome"});
const context = await browser.newContext({viewport:{width:1440,height:920}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
const failures = [];
try {
  for (const [id, types] of Object.entries(expectations)) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
    const page = await context.newPage();
    page.setDefaultTimeout(22000);
    try {
      assert.equal((await page.goto(base+"/experiments/room/database/"+id,{waitUntil:"domcontentloaded",timeout:65000})).status(),200);
      const bench = page.locator("[data-workbench-active] .db-workbench");
      await bench.getByText("PostgreSQL ready",{exact:true}).waitFor();
      const plans = [];
      for (const [index,type] of types.entries()) {
        const host = bench.locator("iframe.db-plan-frame");
        const previous = index ? await host.elementHandle() : null;
        await bench.locator(`[data-plan-variant="${index}"]`).click();
        if (previous) await page.waitForFunction(frame => !frame.isConnected, previous);
        const frame = bench.frameLocator("iframe.db-plan-frame");
        await host.waitFor();
        await frame.locator("body").getByText(type).first().waitFor({state:"attached"});
        plans.push(await frame.locator("body").textContent());
        if (!index) await bench.locator(".db-plan-toolbar button").first().click();
      }
      assert.notEqual(plans[0],plans[1]);
      await bench.locator("[data-db-comparison]").waitFor();
      console.log("PASS",id,"two measured plans and pinned baseline");
    } catch (error) {
      failures.push(id);
      console.error("FAIL",id,error.message, (await page.locator(".db-pane").innerText().catch(()=> "")).slice(-500));
    } finally { await page.close(); }
  }
  assert.deepEqual(failures,[]);
} finally { await browser.close(); }
