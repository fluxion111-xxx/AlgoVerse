import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {capstoneNetworks,capstoneNetRuns} from "../src/lib/experiments/capstoneNetworks.ts";

function readPacket(frame) {
  const b=Buffer.from(frame.bytes);
  if(b.length<42||b.readUInt16BE(12)!==0x800)return null;
  const p=14+(b[14]&15)*4, end=14+b.readUInt16BE(16);
  return {...frame,proto:b[23],type:b[p],flags:b[p+13],src:b.readUInt16BE(p),dst:b.readUInt16BE(p+2),b,p,end};
}
await checkRooms(capstoneNetworks,async(frame,course)=>{
  const [key,,,,,,,,,host,a,b]=capstoneNetRuns.find(r=>"net-cap-"+r[0]===course.id);
  await frame.waitForFunction(k=>window.__netsim?.get().st?.scenario?.id==="cap-"+k,key);
  await frame.locator("[data-testid=canvas]").waitFor();
  const command=(name,line)=>frame.evaluate(([name,line])=>{
    const sim=__netsim.get(), node=Object.values(sim.st.nodes).find(n=>n.name===name);
    sim.send({type:"runCmd",node:node.id,line});
  },[name,line]);
  if(key.startsWith("tcp-"))await command("Server","nc -l 9911 -k");
  if(key.startsWith("http-"))await command("Server","httpd");
  const captures=()=>frame.evaluate(()=>Object.entries(__netsim.get().captures).flatMap(([id,records])=>records.map(r=>({id,seq:r.n,bytes:[...r.bytes]}))));
  async function run(line){
    const before=new Set((await captures()).map(r=>r.id+":"+r.seq));
    const sequence=await frame.evaluate(()=>__netsim.get().st.seq);
    const lines=await frame.evaluate(name=>Object.values(__netsim.get().st.nodes).find(n=>n.name===name).terminal.length,host);
    await command(host,line);
    await frame.evaluate(()=>__netsim.get().send({type:"turbo"}));
    await frame.waitForFunction(seq=>__netsim.get().st?.mode==="paused"&&__netsim.get().st.seq>seq,sequence,{timeout:18000});
    if(key.startsWith("http-")||key.startsWith("dns-"))await frame.waitForFunction(([name,lines,kind])=>Object.values(__netsim.get().st.nodes).find(n=>n.name===name)?.terminal.slice(lines).some(s=>kind==="dns"?s.includes("status:"):s.includes("HTTP/1.1")&&s.includes(" bytes,")),[host,lines,key.slice(0,3)]);
    return (await captures()).filter(r=>!before.has(r.id+":"+r.seq)).map(readPacket).filter(Boolean);
  }
  const left=await run(a), right=await run(b);
  let evidence;
  if(key==="icmp-identity"){
    evidence=[left,right].map(records=>{
      const req=records.find(r=>r.proto===1&&r.type===8), res=records.find(r=>r.proto===1&&r.type===0);
      assert.deepEqual(req.b.subarray(req.p+4,req.end),res.b.subarray(res.p+4,res.end));
      return req.end-req.p-8;
    });assert.deepEqual(evidence,[21,35]);
  }else if(key==="dns-referral"){
    evidence=[left,right].map(records=>{
      const replies=records.filter(r=>r.proto===17&&r.src===53&&(r.b[r.p+10]&128));
      const answer=replies.find(r=>r.b.readUInt16BE(r.p+14)+r.b.readUInt16BE(r.p+16)>0)??replies[0];
      assert.ok(answer,JSON.stringify(records.map(r=>[r.proto,r.src,r.dst,r.b[r.p+10]])));
      const dns=answer.p+8;
      return [answer.b[dns+3]&15,answer.b.readUInt16BE(dns+6),answer.b.readUInt16BE(dns+8)];
    });
    assert.equal(evidence[0][0],0,JSON.stringify(evidence));assert.equal(evidence[0][1],0,JSON.stringify(evidence));assert.ok(evidence[0][2]>0,JSON.stringify(evidence));
    assert.equal(evidence[1][0],0);assert.ok(evidence[1][1]>0);
  }else if(key.startsWith("http-")){
    const payloads=(records,port,direction)=>records.filter(r=>r.proto===6&&r[direction]===port)
      .map(r=>r.b.subarray(r.p+(r.b[r.p+12]>>>4)*4,r.end).toString());
    if(key==="http-status"){
      evidence=[left,right].map(records=>Number(payloads(records,80,"src").join("").match(/HTTP\/1\.1 (\d+)/)?.[1]));
      assert.deepEqual(evidence,[200,404]);
    }else{
      evidence=[left,right].map(records=>payloads(records,80,"dst").join("").match(/Connection: (keep-alive|close)/i)?.[1]);
      assert.deepEqual(evidence,["keep-alive","close"]);
      assert.ok(right.some(r=>r.proto===6&&(r.flags&1)));
    }
  }else if(key.startsWith("tcp-")){
    const r=[left,right].map(p=>p.filter(r=>r.proto===6));
    if(key==="tcp-open-close"){
      evidence=r.map(p=>p.map(f=>f.flags));assert.ok(evidence[0].some(f=>(f&18)===18)&&evidence[1].some(f=>f&4));
    }else{
      evidence=r.map(p=>p.find(f=>f.dst===9911&&f.flags===2).src);assert.notEqual(...evidence);
    }
  }else throw Error("No packet invariant yet for "+key);
  return evidence;
});
