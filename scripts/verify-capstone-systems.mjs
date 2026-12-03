import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {capstoneCpu,capstoneSystemCourses} from "../src/lib/experiments/capstoneSystems.ts";

await checkRooms(capstoneSystemCourses,async(frame,c)=>{
  const [key,,,,,,,policy,,index,field,value]=capstoneCpu.find(r=>"cpu-cap-"+r[0]===c.id);
  await frame.waitForFunction(id=>document.body?.dataset.scheduleLesson==="cap-"+id,key);
  const read=()=>frame.evaluate(()=>({segments:lastResult.segments,jobs:processes,stats:lastResult.stats,quantum:lastScheduledInputs.quantum}));
  async function verify(data) {
    await frame.locator("#ganttTrack .gantt-block").first().waitFor();
    for(const job of data.jobs){
      const segments=data.segments.filter(s=>s.pid===job.id);
      const stat=data.stats.find(p=>p.id===job.id);
      assert.equal(segments.reduce((n,s)=>n+s.end-s.start,0),job.burst);
      assert.ok(segments.every(s=>s.start>=job.arrival));
      assert.equal(stat.response,segments[0].start-job.arrival);
      assert.equal(stat.completion,segments.at(-1).end);
      if(policy==="reserved"||policy==="duty")for(const s of segments)for(let i=s.start;i<s.end;i++)
        assert.ok(policy==="reserved"?i%3===(job.priority-1)%3:i%(2*data.quantum)<data.quantum);
    }
    assert.ok(data.segments.every((s,i)=>i===0||s.start===data.segments[i-1].end));
  }
  const a=await read();await verify(a);
  const input=field==="quantum"?frame.locator("#quantumInput"):frame.locator('[data-field="'+field+'"]').nth(index);
  await input.fill(String(value));await input.press("Tab");await frame.locator("#runBtn").click();
  const b=await read();await verify(b);
  assert.notDeepEqual(a.segments,b.segments);
  return {policy,completion:[a.stats.map(p=>p.completion),b.stats.map(p=>p.completion)],idle:[a,b].map(r=>r.segments.filter(s=>s.pid===null).reduce((n,s)=>n+s.end-s.start,0))};
});
