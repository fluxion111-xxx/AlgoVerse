import assert from "node:assert/strict";import {chromium} from "playwright-core";import {timelines} from "../src/lib/experiments/finalEvents.ts";import {simulateEvents,clockRelation} from "../src/lib/studios/events.ts";
import {capstoneClocks} from "../src/lib/experiments/capstoneEvents.ts";
const b=await chromium.launch({channel:"chrome"}),url="http://localhost:3000",ctx=await b.newContext();await ctx.addCookies([{name:"av-room-language",value:"en",url}]);const failed=[];
const capstone=process.argv.includes("--capstone");if(capstone)process.argv.splice(process.argv.indexOf("--capstone"),1);
try{for(const c of (capstone?capstoneClocks:timelines)){if(process.argv.length>2&&!process.argv.includes(c.id))continue;const p=await ctx.newPage();try{
 await p.goto(url+"/experiments/room/events/"+c.id);const root=p.locator("[data-clock-workbench]"), slider=root.getByRole("slider");await slider.fill(String(c.actions.length));
 const m=simulateEvents(c.actions,c.nodes),clocks=()=>root.locator(".clock-lane header code").allTextContents();
 assert.deepEqual(await clocks(),m.clocks.map(s=>s.time+" · ["+s.vector.join(", ")+"]"));
 for(const i of c.pair)await root.locator('[data-clock-event="'+(i+1)+'"]').click();
 const label=clockRelation(m.trace[c.pair[0]].vector,m.trace[c.pair[1]].vector);if(c.expected)assert.equal(label,c.expected);await root.locator("[data-clock-relation]").getByText({并发:"Concurrent",先发生:"Happens before",后发生:"Happens after",同一时间戳:"Same timestamp"}[label],{exact:false}).waitFor();
 const before=await clocks();await root.getByRole("button",{name:"Local event",exact:true}).click();await root.locator(".clock-lane header code").first().filter({hasNotText:before[0]}).waitFor();console.log("PASS",c.id,label,before.join(" / "));
 }catch(e){failed.push(c.id);console.error("FAIL",c.id,e.message);}finally{await p.close();}}}finally{await b.close();}assert.deepEqual(failed,[]);
