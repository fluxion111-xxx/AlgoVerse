import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base="http://localhost:3000";
const browser=await chromium.launch({channel:"chrome"});
const page=await browser.newPage({viewport:{width:1500,height:960}});
await page.context().addCookies([{name:"av-room-language",value:"en",url:base}]);
const errors=[];
page.on("pageerror", err=>errors.push(err.message));
async function open(id, activity) {
  const response=await page.goto(`${base}/experiments/room/events/${id}`,{waitUntil:"domcontentloaded",timeout:45000});
  assert.equal(response.status(),200);
  const handle=await page.locator("[data-workbench-active] .room-surface iframe").elementHandle();
  const frame=await handle.contentFrame();
  await frame.waitForURL(url=>url.searchParams.get("activity") === activity);
  await frame.waitForFunction(()=>window.state?.current.servers.some(server=>server.state==="leader"));
  await frame.locator("#raft-case").waitFor();
  return frame;
}
try {
  let frame=await open("raft-leader-failover","leader-failover");
  const before=await frame.evaluate(()=>{const leader=state.current.servers.find(node=>node.state==="leader");return {id:leader.id,term:leader.term};});
  await frame.getByRole("button",{name:"Stop leader",exact:true}).click();
  await frame.waitForFunction(prev=>state.current.servers.some(node=>node.state==="leader" && node.term>prev.term && node.id!==prev.id),before);
  const after=await frame.evaluate(()=>{const leader=state.current.servers.find(node=>node.state==="leader");return {id:leader.id,term:leader.term};});
  await frame.getByRole("button",{name:"Resume stopped nodes",exact:true}).click();
  await frame.waitForFunction(prev=>state.current.servers.some(node=>node.id===prev.id && node.state==="follower" && node.term>prev.term),before);
  await frame.locator(`[data-server="${before.id}"]`).getByText(/follower/).waitFor();
  console.log("PASS raft-leader-failover",JSON.stringify({before,after}));

  frame=await open("raft-quorum-commit","quorum-commit");
  const send=frame.getByRole("button",{name:"Send client request",exact:true});
  await send.click();
  await frame.waitForFunction(()=>state.current.servers.some(node=>node.state==="leader" && node.commitIndex===1));
  await frame.getByRole("button",{name:"Stop three followers",exact:true}).click();
  await frame.waitForFunction(()=>state.current.servers.filter(node=>node.state==="stopped").length===3);
  await send.click();
  const at=await frame.evaluate(()=>state.current.time);
  await frame.waitForFunction(start=>state.current.time>start+2*ELECTION_TIMEOUT,at);
  const minority=await frame.evaluate(()=>{const leader=state.current.servers.find(node=>node.state==="leader");return [leader.log.length,leader.commitIndex];});
  assert.deepEqual(minority,[2,1]);
  await frame.getByRole("button",{name:"Resume stopped nodes",exact:true}).click();
  await frame.waitForFunction(()=>state.current.servers.filter(node=>node.commitIndex===2).length>=3);
  await frame.locator("#raft-case").getByText(/log 2 · committed 2/).first().waitFor();
  console.log("PASS raft-quorum-commit",JSON.stringify({minority,restored:2}));
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
