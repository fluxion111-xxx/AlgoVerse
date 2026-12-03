import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {finalGraphics} from "../src/lib/experiments/finalGraphics.ts";
import {capstoneGraphics} from "../src/lib/experiments/capstoneGraphics.ts";
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const url="http://localhost:3000",context=await browser.newContext({viewport:{width:1400,height:920}});
await context.addCookies([{name:"av-room-language",value:"en",url}]);
const failures=[];
const selected=process.argv.slice(2).filter(arg=>arg!=="--capstone");
try{for(const g of Object.values(process.argv.includes("--capstone")?capstoneGraphics:finalGraphics)){
 if(selected.length&&!selected.includes(g.id))continue;
 const p=await context.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 try{
  await p.goto(url+"/experiments/room/graphics/"+g.id,{waitUntil:"domcontentloaded",timeout:90000});
  const bench=p.locator("[data-workbench-active] [data-render-advanced]");
  const tris=bench.locator('[data-render-reading="pipelinePasses"] dd');
  await tris.waitFor({timeout:45000});
  assert.ok(Number(await tris.innerText())>0);
  const bypass=bench.getByRole("checkbox",{name:"Bypass effect"});await bypass.check();await bypass.uncheck();
  const canvas=bench.locator("canvas"), before=await canvas.screenshot();
  for(const s of g.sliders){const f=bench.getByRole("slider",{name:s[0][1],exact:true});await f.fill(String(s[2]===s[4]?s[1]:s[2]));}
  const after=await canvas.screenshot();
  assert.notDeepEqual(after,before);assert.ok(Number(await tris.innerText())>0);
  assert.deepEqual(errors,[]);console.log("PASS",g.id,await tris.innerText());
 }catch(e){console.error("FAIL",g.id,e.message,errors);failures.push(g.id);}finally{await p.close();}
}}finally{await browser.close();}
assert.deepEqual(failures,[]);
