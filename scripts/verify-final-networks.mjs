import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {finalNetworks,finalNetworkData} from "../src/lib/experiments/finalNetworks.ts";

function unpack(record){
  const b=Buffer.from(record.bytes);if(b.length<34||b.readUInt16BE(12)!==2048)return;
  const ip=14,h=(b[ip]&15)*4,p=ip+h,n=b.readUInt16BE(ip+2),frag=b.readUInt16BE(ip+6);
  return {...record,b,h,p,n,offset:(frag&8191)*8,mf:Boolean(frag&8192),proto:b[ip+9],ttl:b[ip+8],src:[...b.subarray(ip+12,ip+16)].join("."),dst:[...b.subarray(ip+16,ip+20)].join("."),ident:b.readUInt16BE(ip+4),type:b[p],code:b[p+1],sport:b.readUInt16BE(p),dport:b.readUInt16BE(p+2)};
}
function validate(key,samples){
  const [a,b]=samples,echo=x=>x.filter(p=>p.proto===1&&p.offset===0&&p.type===8),middle=x=>x.filter(p=>p.link==="R1/R2"), unique=x=>[...new Set(x)];
  switch(key){
    case "serialize": {const rtt=x=>{const y=x.filter(p=>p.link.includes("PC-A")&&p.proto===1);return y.find(p=>p.type===0).t-y.find(p=>p.type===8).t;};const times=samples.map(rtt);assert.ok(times[1]>times[0]+10000);return times;}
    case "overhead": {const lengths=samples.map(x=>echo(x)[0]).map(p=>[p.n,p.b.length]);assert.deepEqual(lengths.map(p=>p[0]),[44,284]);assert.ok(16/lengths[0][1]<256/lengths[1][1]);return lengths;}
    case "hop-mac": {const rows=samples.map(x=>echo(x));assert.equal(unique(rows[0].map(p=>p.b.subarray(0,12).toString("hex"))).length,3);assert.equal(unique(rows[0].map(p=>p.dst)).length,1);assert.equal(unique(rows[1].map(p=>p.link)).length,2);return rows.map(x=>x.map(p=>p.link));}
    case "checksum": {const ttl=samples.map(x=>echo(x).sort((a,b)=>b.ttl-a.ttl));for(const rows of ttl){assert.equal(unique(rows.map(p=>p.b.readUInt16BE(24))).length,3);for(const p of rows){let sum=0;for(let i=14;i<14+p.h;i+=2)sum+=p.b.readUInt16BE(i);while(sum>65535)sum=(sum&65535)+(sum>>>16);assert.equal(sum,65535);}}assert.deepEqual(ttl.map(r=>r.map(p=>p.ttl)),[[9,8,7],[20,19,18]]);return ttl.map(r=>r.map(p=>p.ttl));}
    case "ttl-quote": {const fields=samples.map(x=>{const p=x.find(p=>p.proto===1&&p.type===11);return [p.src,[...p.b.subarray(p.p+24,p.p+28)].join(".")];});assert.notEqual(fields[0][0],fields[1][0]);assert.equal(fields[0][1],"10.0.2.10");assert.equal(fields[1][1],fields[0][1]);return fields;}
    case "frag-tail": {const ranges=samples.map(x=>middle(x).filter(p=>p.src==="10.0.1.10").map(p=>[p.offset,p.n-p.h]));assert.deepEqual(ranges,[[[0,384],[384,384],[768,241]],[[0,384],[384,384],[768,250]]]);return ranges;}
    case "frag-id": {const ids=unique(middle(a).filter(p=>p.src==="10.0.1.10"&&p.offset>0).map(p=>p.ident));assert.equal(ids.length,2);assert.equal(middle(b).filter(p=>p.offset>0).length,0);return ids;}
    case "mtu-dir": {const counts=samples.map(x=>[middle(x).filter(p=>p.src==="10.0.1.10").length,middle(x).filter(p=>p.src==="10.0.2.10").length]);assert.deepEqual(counts,[[3,1],[1,1]]);return counts;}
    case "refragment": {const fragments=(x,link)=>x.filter(p=>p.link===link&&p.src==="10.0.1.10").sort((a,b)=>a.offset-b.offset);const mid=fragments(a,"R1/R2"),end=fragments(a,"R2/Server");assert.ok(end.length>mid.length);let next=0;for(const p of end){assert.equal(p.offset,next);next+=p.n-p.h;}assert.equal(next,1108);assert.equal(end.at(-1).mf,false);assert.equal(fragments(b,"R2/Server").length,1);return end.map(p=>p.offset);}
    case "ports": {const data=samples.map(x=>x.find(p=>p.proto===17&&[8001,8002].includes(p.dport)));assert.deepEqual(data.map(p=>[p.dport,p.b.subarray(p.p+8,14+p.n).toString()]),[[8001,"alpha\n"],[8002,"beta\n"]]);return data.map(p=>p.dport);}
    case "udp-quote": {const tuple=samples.map(x=>{const p=x.find(p=>p.proto===1&&p.type===3&&p.code===3);return p.b.readUInt16BE(p.p+8+(p.b[p.p+8]&15)*4+2);});assert.deepEqual(tuple,[8051,8052]);return tuple;}
    case "dns-name": case "dns-type": {const out=samples.map(x=>{const q=x.find(p=>p.proto===17&&p.dport===53&&!(p.b[p.p+10]&128)),r=x.find(p=>p.proto===17&&p.sport===53&&(p.b[p.p+10]&128));const pos=r.p+8;assert.equal(q.b.readUInt16BE(q.p+8),r.b.readUInt16BE(pos));let i=pos+12;while(r.b[i])i+=r.b[i]+1;i++;return [r.b.readUInt16BE(pos+2)&15,r.b.readUInt16BE(pos+6),r.b.readUInt16BE(i)];});if(key==="dns-name"){assert.equal(out[0][0],0);assert.ok(out[0][1]>0);assert.equal(out[1][0],3);}else{assert.deepEqual(out.map(r=>r[2]),[5,1]);assert.ok(out.every(r=>r[1]>0));}return out;}
    case "http-head": {const responses=samples.map(x=>x.filter(p=>p.link.includes("Client")).filter(p=>p.proto===6&&p.sport===80).map(p=>p.b.subarray(p.p+(p.b[p.p+12]>>>4)*4,14+p.n).toString()).join(""));assert.ok(responses.every(s=>s.includes("200 OK")));const bodies=responses.map(s=>s.split("\r\n\r\n").at(-1).length);assert.equal(bodies[0],0);assert.ok(bodies[1]>0);return bodies;}
    case "tcp-sequence": {return samples.map((x,i)=>{const tcp=x.filter(p=>p.link.includes("Client")).filter(p=>p.proto===6), segment=tcp.find(p=>p.dport===9900&&(p.n-p.h-(p.b[p.p+12]>>>4)*4)>0),len=segment.n-segment.h-(segment.b[segment.p+12]>>>4)*4;assert.equal(len,[4,12][i]);const end=(segment.b.readUInt32BE(segment.p+4)+len)>>>0;assert.ok(tcp.some(p=>p.sport===9900&&p.b.readUInt32BE(p.p+8)===end));return len;});}
  }
  throw Error(key);
}
await checkRooms(finalNetworks,async(f,c)=>{
 const [key,,, ,host,first,second]=finalNetworkData.find(r=>c.id==="net-final-"+r[0]);
 await f.waitForFunction(k=>window.__netsim?.get().st?.scenario?.id==="final-"+k,key);
 const cmd=(host,line)=>f.evaluate(([name,line])=>{const sim=__netsim.get(),node=Object.values(sim.st.nodes).find(n=>n.name===name);sim.send({type:"runCmd",node:node.id,line});},[host,line]);
 const run=()=>f.evaluate(()=>__netsim.get().send({type:"turbo"}));
 const logs=host=>f.evaluate(name=>Object.values(__netsim.get().st.nodes).find(n=>n.name===name).terminal,host);
 const snapshot=()=>f.evaluate(()=>{const s=__netsim.get();return Object.values(s.st.sniffers).flatMap(t=>{const l=s.st.links[t.linkId],link=[s.st.nodes[l.a.node].name,s.st.nodes[l.b.node].name].sort().join("/");return (s.captures[t.id]||[]).map(p=>({link,t:p.t,nth:p.n,bytes:Array.from(p.bytes)}));});});
 for(const line of key==="ports"?["nc -l 8001 -u","nc -l 8002 -u"]:key==="http-head"?["httpd"]:key==="tcp-sequence"?["nc -l 9900 -k"]:[])await cmd("Server",line);
 async function probe(line){
  const start=await snapshot(),base=await logs(host);
  await cmd(host,line);await run();
  await f.waitForFunction(([name,begin,isPing,key,line])=>{const sim=__netsim.get(),n=Object.values(sim.st.nodes).find(n=>n.name===name);return isPing?n.terminal.slice(begin).some(t=>t.includes("packets transmitted")):key==="http-head"?n.terminal.slice(begin).some(l=>l.includes("200 OK")):key==="tcp-sequence"?Object.values(sim.st.nodes).find(n=>n.name==="Server").terminal.some(l=>l.includes(line.split(" ").at(-1))):Object.values(sim.captures).some(list=>list.length)&&sim.st.mode!=="turbo";},[host,base.length,line.startsWith("ping"),key,line],{timeout:12000});
  if (key==="http-head" || key==="tcp-sequence") await f.waitForTimeout(220);
  const rows=await snapshot(),seen=new Set(start.map(p=>p.link+"-"+p.nth));return rows.filter(p=>!seen.has(p.link+"-"+p.nth)).map(unpack).filter(Boolean);
 }
 if(key==="serialize")await probe("ping -c 1 192.168.1.20");
 const a=await probe(first),b=await probe(second);
 try{return validate(key,[a,b]);}catch(e){throw Error(e.message+" | "+JSON.stringify([a,b].map(r=>r.slice(0,9).map(p=>[p.link,p.proto,p.type,p.offset,p.n])))+" | "+(await logs(host)).slice(-6));}
});
