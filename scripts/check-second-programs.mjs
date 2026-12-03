import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { secondRoundPrograms } from "../src/lib/experiments/secondRoundPrograms.ts";

const outputs = [
  ["[3, 8] False True","[3] True True"],["8","12"],["3 8","2 9"],
  ["3\ncleanup\ncheckpoint","3\nresume\n9\ncheckpoint\ncleanup"],["(-3, 4)","(3, 7)"],
  [/^7 \d+$/,/^7 \d+$/],["False [1, 2]","True [1, 2]"],["[4, 9] [4, 9]","[4] [4, 9]"],
  ["NoneType ValueError","ValueError ValueError"],["['ab'] cd","['ab', '', 'cd'] None"],
  ["expired 0\ndestroy","destroy\nexpired 1"],["1","7"],["+1\n+2\nready\n-2\n-1","+1\n-1\ncaught 2"],["3","8"],["1 1 1 1","1 1 2 3"],
];
const browser = await chromium.launch({channel:"chrome"});
const url = "http://localhost:3000";
const context = await browser.newContext();
await context.addCookies([{name:"av-room-language",value:"en",url}]);
const failures = [];
try {
 for (const [i, lesson] of secondRoundPrograms.entries()) {
  if(process.argv.length>2 && !process.argv.includes(lesson.id)) continue;
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const response = expected => page.waitForResponse(r=>r.url().endsWith("/api/experiments/program") && r.request().method()==="POST" && r.request().postDataJSON()?.source===expected,{timeout:80000}).then(r=>r.json());
  try {
   const first = response(lesson.source(false));
   await page.goto(url+"/experiments/room/programming/"+lesson.id,{waitUntil:"domcontentloaded",timeout:90000});
   const bench = page.locator('[data-program-lesson="'+lesson.id+'"]');
   const a = await first;
   assert.equal(a.state,"ok",a.stderr || JSON.stringify(a).slice(0,450));
   await bench.getByRole("slider",{name:"Select debug step"}).fill("1");
   await bench.getByRole("button",{name:lesson.choices[1][1],exact:true}).click();
   const second = response(lesson.source(true));
   await bench.getByRole("button",{name:"Run debugger",exact:true}).click();
   const b = await second;
   assert.equal(b.state,"ok",b.stderr || JSON.stringify(b).slice(0,450));
   for (const [k,run] of [a,b].entries()) {
    assert.ok(run.steps.length>1);
    const match=outputs[i][k];
    if(typeof match==="string") assert.equal(run.stdout.trim(),match);
    else assert.match(run.stdout.trim(),match);
   }
   assert.notEqual(a.stdout,b.stdout);
   console.log("PASS",lesson.id,a.steps.length,b.steps.length,JSON.stringify([a.stdout.trim(),b.stdout.trim()]));
  } catch(e) {failures.push(lesson.id); console.error("FAIL",lesson.id,e.message);}
  finally {await page.close();}
 }
} finally {await browser.close();}
assert.deepEqual(failures,[]);
