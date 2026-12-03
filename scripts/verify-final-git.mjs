import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {gitInvestigations} from "../src/lib/experiments/finalGit.ts";
const browser=await chromium.launch({channel:"chrome"}),base="http://localhost:3000";
const failed=[];
try{for(const c of gitInvestigations){
 if(process.argv.length>2&&!process.argv.includes(c.id))continue;
 const page=await browser.newPage();
 try{
  const take=()=>page.waitForResponse(r=>r.url().endsWith("/api/experiments/git")&&r.request().method()==="POST").then(async r=>{const data=await r.json();assert.ok(r.ok(),JSON.stringify(data));return data;});
  const first=take();await page.goto(base+"/experiments/room/git/"+c.id);
  const a=await first;const select=page.locator("[data-git-variant]");await select.waitFor();const second=take();await select.selectOption("1");const b=await second;
  const row=r=>r.trial.steps.at(-1),A=row(a),B=row(b);
  const key=c.id.slice(10);
  if(key==="merge-markers"){assert.match(B[2],/<<<<<<</);assert.ok(!A[2].includes("<<<<<<<"));assert.equal(A[5],B[5]);}
  if(key==="resolve"){assert.equal(a.log[0].parent.length,2);assert.equal(b.log[0].parent.length,2);assert.notEqual(A[4],B[4]);}
  if(key==="line-merge"){assert.match(B[4],/RED\ngreen\nBLUE/);assert.notEqual(A[4],B[4]);}
  if(["cherry-ancestry","ref-delete"].includes(key)){assert.equal(A[6],"reachable false");assert.equal(B[6],"reachable true");}
  if(key==="amend"){assert.equal(A[4],B[4]);assert.equal(a.log.length+1,b.log.length);}
  if(key==="tag-object"){assert.match(A[6],/^commit/);assert.match(B[6],/^tag/);assert.equal(A[6].slice(-8),B[6].slice(-8));}
  if(["blob-id","tree-name"].includes(key)){assert.match(A[6],/true$/);assert.match(B[6],/false$/);}
  if(key==="metadata"){assert.notEqual(A[5],B[5]);assert.equal(A[6].slice(-8),B[6].slice(-8));}
  if(key==="first-parent"){assert.equal(A[6],"main change");assert.equal(B[6],"side change");}
  if(key==="merge-base"){assert.equal(A[6],"palette");assert.equal(B[6],"side change");}
  if(key==="dirty-switch"){assert.equal(A[2],"local draft");assert.equal(B[2],"side text");}
  if(key==="untrack"){assert.equal(A[4],"∅");assert.equal(B[2],"∅");assert.notEqual(A[2],B[2]);}
  if(key==="resurrect"){assert.equal(A[4],"∅");assert.equal(A[2],B[4]);}
  if(key==="tag-rewrite"){assert.notEqual(A[6],B[6]);assert.equal(B[6],"next release");}
  if(key==="ff-guard"){assert.match(A[6],/FastForward/);assert.equal(b.log[0].parent.length,2);}
  await page.locator("[data-git-index] input[type=range]").fill("1");
  assert.deepEqual(await page.locator("[data-git-zone] code").allTextContents(),b.trial.steps[1].slice(2,5));
  console.log("PASS",c.id,JSON.stringify({a:A[6]||A[5],b:B[6]||B[5],commits:[a.log.length,b.log.length]}));
 }catch(e){failed.push(c.id);console.error("FAIL",c.id,e.message);}finally{await page.close();}
}}finally{await browser.close();}assert.deepEqual(failed,[]);
