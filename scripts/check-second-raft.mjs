import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {secondRaft} from "../src/lib/experiments/secondRoundRaft.ts";
const checks={
 "repeat-vote":(node,reply)=>reply?.granted===true,
 "second-vote":(node,reply)=>reply?.granted===false,
 "newer-tail":(node,reply)=>reply?.granted===true,
 "tie-length":(node,reply)=>reply?.granted===true,
 "obsolete-vote":(node,reply)=>reply?.granted===false && reply.term===4,
 "stale-endorsement":(node,reply)=>node.voteGranted[1]===false,
 "duplicate-endorsement":(node,reply)=>node.state==='candidate' && Object.values(node.voteGranted).filter(Boolean).length===1,
 "candidate-pulse":(node,reply)=>node.state==='follower' && node.term===3,
 "old-pulse":(node,reply)=>reply?.success===false && node.electionAlarm===150000,
 "empty-suffix":(node,reply)=>reply?.success===true && node.log.length===3,
 "entry-retry":(node,reply)=>reply?.success===true && node.log.length===2 && reply.matchIndex===2,
 "commit-floor":(node,reply)=>reply?.success===true && node.commitIndex===2,
 "missing-prefix":(node,reply)=>reply?.success===false && node.log.length===1 && node.commitIndex===0,
 "same-index":(node,reply)=>reply?.success===false && node.log[1].term===2,
 "overwrite":(node,reply)=>reply?.success===true && node.log.map(x=>x.term).join(',')==='1,3',
};
await checkRooms(secondRaft,async(frame,item)=>{
 const mode=item.id.slice(8),action=k=>frame.locator('[data-raft-action="'+k+'"]').click();
 await frame.locator('[data-raft-fixture="r2-'+mode+'"]').waitFor();
 const read=()=>frame.evaluate(()=>({node:state.current.servers[1],reply:state.current.messages.find(m=>m.from===2 && m.to===1 && m.direction==="reply")}));
 await action("step");const {node,reply}=await read();assert.ok(checks[mode](node,reply),JSON.stringify({node,reply}));
 await action("reset");await action("stop");await action("step");const stopped=await read();assert.equal(stopped.node.state,"stopped");assert.equal(stopped.reply,undefined);return [node.state,node.log.length,reply?.granted??reply?.success];
});
