import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {capstoneGitInvestigations} from "../src/lib/experiments/capstoneGit.ts";
const browser=await chromium.launch({channel:"chrome"});
const failures=[];
try{
  for(const c of capstoneGitInvestigations){
    if(process.argv.length>2&&!process.argv.includes(c.id))continue;
    const page=await browser.newPage();
    const response=()=>page.waitForResponse(r=>r.url().endsWith("/api/experiments/git")&&r.request().method()==="POST").then(async r=>{const result=await r.json();assert.ok(r.ok(),JSON.stringify(result));return result;});
    try{
      const a=response();await page.goto("http://localhost:3000/experiments/room/git/"+c.id);
      const first=await a;
      const selector=page.locator("[data-git-variant]");
      const b=response();await selector.selectOption("1");const second=await b;
      const output=[first,second].map(result=>{
        if(c.id==="git-cap-squash")return String(result.log.length);
        const row=result.trial.steps.at(-1);

        return c.id==="git-cap-stage-order"?row[4]:row[6];
      });
      assert.deepEqual(output,c.expected);
      const slider=page.locator("[data-git-index] input[type=range]");
      await slider.fill("1");
      assert.deepEqual(await page.locator("[data-git-zone] code").allTextContents(),second.trial.steps[1].slice(2,5));
      console.log("PASS",c.id,JSON.stringify(output));
    }catch(error){failures.push(c.id); console.error("FAIL",c.id,error.message);}
    finally{await page.close();}
  }
}finally{await browser.close();}
assert.deepEqual(failures,[]);
