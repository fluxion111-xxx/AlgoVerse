import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {capstoneRaft} from "../src/lib/experiments/capstoneEvents.ts";
const expected={
  "stop-suppress":["follower",4,[1,3,3],0],
  "higher-request":["follower",6,[1,3,3],0],
  "heartbeat-no-truncate":["follower",4,[1,3,3],0],
  "conflicting-rewrite":["follower",4,[1,3,4],0],

  "vote-last-term":["follower",5,[1,3,3],0],
};
await checkRooms(capstoneRaft.map(c=>({...c,space:"events"})),async(f,c)=>{
  const key=c.id.slice("raft-cap-".length);
  await f.locator('[data-raft-fixture="cap-'+key+'"]').waitFor();
  const action=k=>f.locator('[data-raft-action="'+k+'"]').click();
  const snapshot=()=>f.evaluate(()=>{
    const n=state.current.servers[1];
    return [n.state,n.term,n.log.map(x=>x.term),n.commitIndex,n.votedFor,
      state.current.messages.filter(m=>m.from===2&&m.direction==="reply").map(m=>[m.type,m.success??m.granted??m.voteGranted])];
  });
  await action("step");const standard=await snapshot();
  assert.deepEqual(standard.slice(0,4),expected[key],JSON.stringify(standard));
  if(key==="vote-last-term")assert.equal(standard[4],3);
  await action("reset");await action("stop");await action("step");
  const stopped=await snapshot();assert.equal(stopped[0],"stopped");assert.deepEqual(stopped[2],[1,3,3]);assert.deepEqual(stopped[5],[]);
  return [standard,stopped];
});
