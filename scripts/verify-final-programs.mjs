import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { finalPrograms } from "../src/lib/experiments/finalPrograms.ts";
import { capstonePrograms } from "../src/lib/experiments/capstonePrograms.ts";

const outputs = [
  [
    "[2, 1]",
    "[1, 2]"
  ],
  [
    "stream disk checkpoint",
    "checkpoint stream disk"
  ],
  [
    "[4, 7, 12, 16] [7, 12]",
    "[4, 8, 12, 16] [7, 12]"
  ],
  [
    "0 2",
    "3 2"
  ],
  [
    "3 2",
    "1 0"
  ],
  [
    "8 8 True",
    "5 8 True"
  ],
  [
    "defer 5",
    "apply 5"
  ],
  [
    "[4, 9] [4, 9] True",
    "[4] [9] False"
  ],
  [
    "0 1",
    "1 9"
  ],
  [
    "detail",
    "base"
  ],
  [
    "7\ndrop",
    "drop\n7"
  ],
  [
    "2",
    "3"
  ],
  [
    "4 3",
    "4 8"
  ],
  [
    "246",
    "546"
  ],
  [
    "middle\nnormal",
    "resumed 7"
  ]
];
const browser = await chromium.launch({channel:"chrome"});
const url = process.env.ALGOVERSE_TEST_SITE || "http://localhost:3000";
assert.match(url, /^http:\/\/localhost:\d+$/);
const context = await browser.newContext();
await context.addCookies([{name:"av-room-language",value:"en",url}]);
const failures = [];
try {
 const capstone=process.argv.includes('--capstone');
 const selected=process.argv.slice(2).filter(arg=>arg!=='--capstone');
 for (const [i, lesson] of (capstone?capstonePrograms:finalPrograms).entries()) {
  if(selected.length && !selected.includes(lesson.id)) continue;
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const response = expected => page.waitForResponse(r=>r.url().endsWith("/api/experiments/program") && r.request().method()==="POST" && r.request().postDataJSON()?.source===expected,{timeout:80000}).then(r=>r.json());
  try {
   const first = response(lesson.source(false));
   await page.goto(url+"/experiments/room/programming/"+lesson.id,{waitUntil:"domcontentloaded",timeout:90000});
   const bench = page.locator('[data-program-lesson="'+lesson.id+'"]');
   const a = await first;
   assert.equal(a.state,"ok",a.stderr || JSON.stringify(a).slice(0,450));
   await bench.locator('input[type="range"]:not([max="0"])').first().waitFor();
   await bench.getByRole("slider",{name:"Select debug step"}).fill("1");
   await bench.getByRole("button",{name:lesson.choices[1][1],exact:true}).click();
   const second = response(lesson.source(true));
   await bench.getByRole("button",{name:"Run debugger",exact:true}).click();
   const b = await second;
   assert.equal(b.state,"ok",b.stderr || JSON.stringify(b).slice(0,450));
   for (const [k,run] of [a,b].entries()) {
    assert.ok(run.steps.length>1);
    const match=(capstone?lesson.expected:outputs[i])[k];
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
