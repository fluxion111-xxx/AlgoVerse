import assert from "node:assert/strict";import {checkRooms} from "./second-room-browser.mjs";import {replicaLabs} from "../src/lib/experiments/finalEvents.ts";
await checkRooms(replicaLabs.map(c=>({...c,space:"events"})),async(f,c)=>{
 const key=c.id.slice(11),action=name=>f.locator('[data-raft-action="'+name+'"]').click();
 await f.locator('[data-raft-fixture="final-'+key+'"]').waitFor();await action("step");await action("step");
 const r=await f.evaluate(()=>{const s=state.current.servers[0],m=state.current.messages.find(m=>m.from===1&&m.to===2&&m.direction==="request");return {role:s.state,term:s.term,commit:s.commitIndex,match:s.matchIndex[2],next:s.nextIndex[2],other:s.nextIndex[3],packet:m&&[m.prevIndex,m.entries.length,m.commitIndex]};});
 const check={"ack-order":r.match===4,"floor":r.next===1,"quorum":r.commit===3,"duplicate":r.match===4&&r.commit===0,"lost-role":r.role==="follower"&&r.term===5,"probe":r.packet?.[0]===4&&r.packet[1]===0,"cap":r.packet&&r.packet[2]===r.packet[0]+r.packet[1]&&r.packet[2]<6,"peer-isolation":r.other===3&&r.next===4};
 assert.ok(check[key],JSON.stringify(r));await action("reset");await action("stop");await action("step");assert.equal(await f.evaluate(()=>state.current.servers[0].state),"stopped");return r;
});
