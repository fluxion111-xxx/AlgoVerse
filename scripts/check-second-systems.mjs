import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {secondCpu,secondCpuData} from "../src/lib/experiments/secondRoundSystems.ts";
await checkRooms(secondCpu,async(frame,item)=>{
 await frame.waitForFunction(key=>document.body?.dataset.scheduleLesson===key,item.id.slice(4));
 await frame.locator("#ganttTrack .gantt-block").first().waitFor();
 const read=()=>frame.evaluate(()=>lastResult);
 const before=await read();const alt=secondCpuData.find(r=>r[0]===item.id)[5];
 if(item.id==="cpu-r2-last-slice"){
  await frame.locator("#quantumInput").fill("4");await frame.locator("#runBtn").click();
  const changed=await read();
  assert.notDeepEqual(before.segments,changed.segments);
  assert.ok(changed.segments.some(s=>s.name==="P1"&&s.end-s.start===3));
 }
 const label=await frame.evaluate(key=>ALGORITHMS.find(a=>a.key===key).label,alt);
 await frame.getByRole("button",{name:label,exact:true}).click();await frame.locator("#runBtn").click();
 const after=await read();assert.notDeepEqual(before.segments,after.segments);
 for(const {stats,segments} of [before,after]) for(const p of stats){assert.equal(p.waiting,p.completion-p.arrival-p.burst);assert.equal(segments.filter(s=>s.name===p.name).reduce((n,s)=>n+s.end-s.start,0),p.burst);}
 return [before.avg,after.avg];
});
