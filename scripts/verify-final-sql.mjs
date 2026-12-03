import assert from "node:assert/strict";
import {PGlite} from "@electric-sql/pglite";
import {chromium} from "playwright-core";
import {finalSql} from "../src/lib/experiments/finalSql.ts";
const db=await PGlite.create(), browser=await chromium.launch({channel:"chrome"});
const url="http://localhost:3000", context=await browser.newContext();
await context.addCookies([{name:"av-room-language",value:"en",url}]);
const failed=[];
try {
 for(const row of finalSql){
  if(process.argv.length>2&&!process.argv.includes(row.id))continue;
  const page=await context.newPage();
  try {
   await page.goto(url+"/experiments/room/database/"+row.id,{waitUntil:"domcontentloaded",timeout:90000});
   const bench=page.locator("[data-workbench-active] .db-workbench");
   await bench.getByText("PostgreSQL ready",{exact:true}).waitFor();
   for(const [i,v] of row.variants.entries()){
    const query=row.sql.replaceAll("@",v);
    assert.equal(Number((await db.query(query)).rows[0].n),row.expected[i]);
    const plan=bench.locator("iframe.db-plan-frame");
    const old=i?await plan.elementHandle():null;
    await bench.locator('[data-plan-variant="'+i+'"]').click();
    if(old) await page.waitForFunction(f=>!f.isConnected,old);
    await bench.frameLocator("iframe.db-plan-frame").locator("body").getByText(/Aggregate|Result|Limit|WindowAgg|Subquery Scan/i).first().waitFor({state:"attached"});
   }
   console.log("PASS",row.id,row.expected);
  } catch(e){failed.push(row.id);console.error("FAIL",row.id,e.message);}
  finally{await page.close();}
 }
}finally{await browser.close();await db.close();}
assert.deepEqual(failed,[]);
