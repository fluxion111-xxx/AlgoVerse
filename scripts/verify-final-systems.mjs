import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {finalSystems,finalWorkloads} from "../src/lib/experiments/finalSystems.ts";
function verifyPolicy({jobs,segments,quantum},policy) {
  const ticks = segments.flatMap(s=>Array(s.end-s.start).fill(s.pid));
  for(let time=0;time<ticks.length;time++){
    const before=ticks.slice(0,time), served=(p,start=0)=>before.slice(start).filter(id=>id===p.id).length;
    const ready=jobs.filter(p=>p.arrival<=time && served(p)<p.burst);
    if(!ready.length){assert.equal(ticks[time],null);continue;}
    const chosen=ready.find(p=>p.id===ticks[time]);assert.ok(chosen,`illegal dispatch at ${time}`);
    const rank=p=>{
      const service=served(p),wait=time-p.arrival-service;
      if(policy==="edf")return p.arrival+p.priority;
      if(policy==="llf")return p.arrival+p.priority-time-(p.burst-service);
      if(policy==="aging")return p.priority-Math.floor(wait/2);
      if(policy==="hrrn")return -(p.burst+wait)/p.burst;
      const since=policy==="boost"?time-time%(4*quantum):0,used=served(p,since);
      return used<quantum?0:used<3*quantum?1:2;
    };
    if(policy==="stride"){
      for(const peer of ready.filter(p=>p.arrival===chosen.arrival))
        assert.ok(served(chosen)/chosen.priority<=served(peer)/peer.priority+1e-8);
    } else if(policy!=="hrrn" || ticks[time-1]!==chosen.id){
      assert.equal(rank(chosen),Math.min(...ready.map(rank)),policy+" at "+time);
      if(policy==="hrrn")assert.ok(ticks.slice(time,time+chosen.burst).every(pid=>pid===chosen.id));
    }
  }
}
await checkRooms(finalSystems,async(f,c)=>{
 const key=c.id.slice(4);await f.waitForFunction(k=>document.body?.dataset.scheduleLesson===k,key);
 const [, , , policy,index,field,value]=finalWorkloads.find(r=>"final-"+r[0]===key);
 const read=()=>f.evaluate(()=>({jobs:lastScheduledInputs.processes,quantum:lastScheduledInputs.quantum,segments:lastResult.segments,stats:lastResult.stats}));
 async function check(data){verifyPolicy(data,policy);for(const p of data.stats){const segs=data.segments.filter(s=>s.pid===p.id);assert.equal(segs[0].start-p.arrival,p.response);assert.equal(segs.at(-1).end,p.completion);assert.equal(segs.reduce((s,v)=>s+v.end-v.start,0),p.burst);assert.equal(p.waiting,p.completion-p.arrival-p.burst);}await f.locator("#ganttTrack .gantt-block").first().waitFor();}
 const a=await read();await check(a);
 async function editField(i,k,v) {
   const edit=k==="quantum"?f.locator("#quantumInput"):f.locator('[data-field="'+k+'"]').nth(i);
   await edit.fill(String(v));await edit.press("Tab");
   if(k!=="quantum")await f.waitForFunction(([i,k,v])=>processes[i][k]===v,[i,k,v],{timeout:5000});
 }
 if(field==="scale"){
   for(const [i,job] of a.jobs.entries())for(const k of ["arrival","burst"])await editField(i,k,job[k]*value);
 } else await editField(index,field,value);
 await f.locator("#runBtn").click();
 const b=await read();await check(b);assert.notDeepEqual(a.segments,b.segments,JSON.stringify([a.jobs,b.jobs]));
 if(field==="scale")assert.deepEqual(b.segments,a.segments.map(s=>({...s,start:s.start*value,end:s.end*value})));
 return {policy,A:a.stats.map(p=>p.completion),B:b.stats.map(p=>p.completion)};
});
