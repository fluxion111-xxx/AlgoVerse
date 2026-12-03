import assert from "node:assert/strict";
import {checkRooms} from "./second-room-browser.mjs";
import {secondNetworks} from "../src/lib/experiments/secondRoundNetworks.ts";
await checkRooms(secondNetworks,async(f,item)=>{
 const key=item.id.slice(7);
 await f.waitForFunction(k=>window.__netsim?.get().st?.scenario?.id===k,key);
 const send=(name,msg)=>f.evaluate(([name,msg])=>{const s=__netsim.get(),node=Object.values(s.st.nodes).find(n=>n.name===name);if(!node)throw Error(name);s.send({...msg,node:node.id});},[name,msg]);
 const cmd=(name,line)=>send(name,{type:"runCmd",line});
 const turbo=()=>f.getByTestId("btn-turbo").click();
 const wait=async(name,pattern)=>{try{await f.waitForFunction(([name,pat])=>Object.values(__netsim.get().st.nodes).find(n=>n.name===name).terminal.some(l=>new RegExp(pat,"i").test(l)),[name,pattern],{timeout:12000});}catch(e){throw Error(pattern+" "+JSON.stringify(await f.evaluate(name=>Object.values(__netsim.get().st.nodes).find(n=>n.name===name)?.terminal.slice(-8),name)));}};
 const ping=async(ip,host="PC-A")=>{await cmd(host,"ping -c 2 "+ip);await turbo();};
 if(key==="sw-multi"){await ping("10.0.0.4");await wait("PC-A","bytes from 10.0.0.4");await ping("10.0.0.3");await wait("PC-A","bytes from 10.0.0.3");assert.ok(await f.evaluate(()=>Object.values(Object.values(__netsim.get().st.nodes).find(n=>n.name==="Switch1").macTable).filter(e=>e.port===7).length>=2));}
 if(key==="gs-sniffer"){
  const delays=()=>f.evaluate(()=>{
   const entries=Object.values(__netsim.get().captures).flat(),start=new Map(),rtts=[];
   for(const {bytes:b,t} of entries){if(b[12]!==8||b[13]!==0||b[23]!==1)continue;const h=14+(b[14]&15)*4,seq=b[h+6]*256+b[h+7];if(b[h]===8)start.set(seq,t);if(b[h]===0&&start.has(seq))rtts.push(t-start.get(seq));}return rtts;
  });
  await ping("192.168.1.20");await wait("PC-A","bytes from");
  const before=await delays();assert.ok(before.length);
  await f.evaluate(()=>{const s=__netsim.get();s.send({type:"setLink",id:Object.values(s.st.sniffers)[0].linkId,props:{delayUs:25000}});});
  await ping("192.168.1.20");await f.waitForFunction(()=>Object.values(__netsim.get().st.nodes).find(n=>n.name==="PC-A").terminal.filter(s=>s.includes("bytes from")).length>=4);
  const after=await delays();assert.ok(after.at(-1)>before.at(-1));return [before.at(-1),after.at(-1)];
 }
 if(key==="arp-cache"){
  const cache=()=>f.evaluate(()=>Object.values(__netsim.get().st.nodes).find(n=>n.name==="PC-A").arp);
  await ping("10.0.0.2");await wait("PC-A","bytes from");assert.ok((await cache())["10.0.0.2"]);
  await cmd("PC-A","arp -s 10.0.0.9 aa:bb:cc:dd:ee:ff");await cmd("PC-A","arp -a");await wait("PC-A","aa:bb:cc:dd:ee:ff.*PERM");
  await cmd("PC-A","arp -d 10.0.0.2");await f.waitForFunction(()=>!Object.values(__netsim.get().st.nodes).find(n=>n.name==="PC-A").arp["10.0.0.2"]);
  await ping("10.0.0.2");
  await f.waitForFunction(()=>Object.values(__netsim.get().st.nodes).find(n=>n.name==="PC-A").terminal.filter(l=>l.includes("bytes from")).length>=4);
  const table=await cache();assert.ok(table["10.0.0.2"]&&!table["10.0.0.2"].static);assert.ok(table["10.0.0.9"].static);
 }
 if(key==="vlan-access"){await ping("10.0.0.2");await wait("PC-A","bytes from");await ping("10.0.0.3");await wait("PC-A","0 received|100% packet loss");
  const ports=await f.evaluate(()=>Object.values(__netsim.get().st.nodes).find(n=>n.name==="Switch1").ports.map((p,i)=>({mode:"access",vlan:i===2?10:p.vlan,trunkVlans:[]})));
  await send("Switch1",{type:"setSwitchVlan",enabled:true,ports});await ping("10.0.0.3");await wait("PC-A","bytes from 10.0.0.3");
 }
 if(key==="ip-two-subnets"){await ping("10.0.2.10");await wait("PC-A","unreachable|0 received|no route");for(const [name,ip] of [["PC-A","10.0.1.10"],["PC-B","10.0.2.10"]])await send(name,{type:"setIface",iface:"eth0",ip,prefix:16,up:true});await ping("10.0.2.10");await wait("PC-A","bytes from");}
 if(key==="ip-gateway"){await send("PC-A",{type:"setGateway",gw:"10.0.1.1"});await ping("10.0.2.10");await wait("PC-A","0 received|unreachable");await send("PC-B",{type:"setGateway",gw:"10.0.2.1"});await ping("10.0.2.10");await wait("PC-A","bytes from");}
 if(key==="static-2router"||key==="static-default"){
  if(key==="static-default") await send("R1",{type:"setGateway",gw:"10.0.12.2"});
  else{await send("R1",{type:"addRoute",cidr:"10.0.2.0/24",gw:"10.0.12.2"});await ping("10.0.2.10");await wait("PC-A","0 received|unreachable");await send("R2",{type:"addRoute",cidr:"10.0.1.0/24",gw:"10.0.12.1"});}
  await ping("10.0.2.10");await wait("PC-A","bytes from");
 }
 if(key==="rip-basic"){await turbo();await f.waitForFunction(()=>Object.values(__netsim.get().st.nodes).some(n=>n.routes?.some(r=>r.kind==="rip")));await ping("10.0.9.10");await wait("PC-A","bytes from");}
 if(key==="udp-basics"){for(const data of ["first-block","second-block"]){await cmd("Server","nc -l 9000 -u");await cmd("Client","nc 10.0.0.2 9000 -u "+data);await turbo();await wait("Server",data);}}
 if(key==="tcp-reliability"){await cmd("Server","iperf -s");await cmd("Client","iperf -c 10.0.2.10 -n 400000");await turbo();await wait("Client","MBytes|KBytes");assert.ok(await f.evaluate(()=>{const n=Object.values(__netsim.get().st.nodes).find(n=>n.name==="Client");return [...Object.values(n.sockets),...n.tcpHistory].some(s=>s.stats?.retx>0);}));}
 const evidence=await f.evaluate(()=>{const s=__netsim.get();return [s.st.time,Object.keys(s.st.nodes).length,Object.values(s.captures).flat().length];});assert.ok(evidence[0]>0);return evidence;
});
