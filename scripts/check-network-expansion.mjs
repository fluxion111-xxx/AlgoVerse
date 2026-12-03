import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "http://localhost:3000";
const activities = ["link-fcs","sw-aging","arp-router","vlan-intervlan","frag-basic","static-multihop","rip-split-horizon","rip-failure",
  "ospf-adjacency","bgp-ebgp","bgp-ibgp","tcp-handshake","tcp-teardown","tcp-fastretx","tcp-flowcontrol","tcp-rto","dns-caching",
  "link-coding","link-framing","link-domains","gs-filters","gs-stepping","rip-metric","ospf-cost","bgp-path","udp-unreachable","nat-portforward"];
const exercises = Object.fromEntries(activities.map(name=>[`net-${name}`,name]));
Object.assign(exercises,{"net-dhcp-lease":"dhcp-dora","net-prefix-route":"ip-lpm","net-outbound-nat":"nat-pat"});
const commandChecks = {
  "link-fcs": [["PC-A","ping -c 1 10.0.0.2"]], "sw-aging": [["PC-A","ping -c 1 10.0.0.2"]],
  "tcp-handshake": [["Server","nc -l 7000"],["Client","nc 10.0.0.2 7000 hello-tcp"]],
  "tcp-teardown": [["Server","nc -l 7000"],["Client","nc 10.0.0.2 7000 bye"]],
  "tcp-flowcontrol": [["Server","iperf -s -R 8000"],["Client","iperf -c 10.0.0.2 -n 80000"]],
  "tcp-fastretx": [["Server","iperf -s"],["Client","iperf -c 10.0.2.10 -n 120000"]],
  "tcp-rto": [["Server","iperf -s"],["Client","iperf -c 10.0.2.10 -n 120000"]],
  "dns-caching": [["Client","dig example.com"]],
  "arp-router": [["PC-A","ping -c 2 10.0.2.10"]],
  "vlan-intervlan": [["PC-A","ping -c 3 10.0.20.10"]],
  "frag-basic": [["PC-A","ping -c 1 -s 1400 10.0.2.10"]],
  "static-multihop": [["PC-A","ping -c 2 10.0.3.10"]],
  "ip-lpm": [["PC-A","ping -c 2 10.0.9.10"]],
  "dhcp-dora": [["Client","dhclient"]],
  "nat-pat": [["Inside-PC","ping -c 3 203.0.113.9"]],
  "link-coding": [["PC-A","ping -c 1 10.0.0.2"]],
  "link-framing": [["PC-A","ping -c 1 10.0.0.2"]],
  "link-domains": [["PC-A","ping -c 1 10.0.0.2"]],
  "gs-filters": [["PC-A","ping -c 2 192.168.1.20"]],
  "gs-stepping": [["PC-A","ping -c 1 192.168.1.20"]],
  "udp-unreachable": [["Client","nc 10.0.0.2 9999 -u knock"]],
  "nat-portforward": [["Inside-PC","nc -l 7000"],["Internet-Srv","nc 203.0.113.1 8080 hello-from-outside"]],
};
const configure = {
  "static-multihop": [
    ["R1",{type:"addRoute",cidr:"10.0.3.0/24",gw:"10.0.12.2"}],
    ["R3",{type:"addRoute",cidr:"10.0.1.0/24",gw:"10.0.23.2"}],
  ],
  "ip-lpm": [["R1",{type:"addRoute",cidr:"10.0.9.0/24",gw:"10.0.12.2"}]],
  "dhcp-dora": [["Gateway",{type:"setDhcpServer",cfg:{enabled:true,iface:"eth0",poolStart:"10.0.0.100",poolEnd:"10.0.0.150",prefix:24,gateway:"10.0.0.1",dns:"10.0.0.53"}}]],
  "nat-pat": [["NAT-RTR",{type:"setNat",enabled:true,outsideIface:"eth1",insideIfaces:["eth0"]}]],
  "nat-portforward": [["NAT-RTR",{type:"addPortForward",proto:6,outsidePort:8080,insideIp:"192.168.1.10",insidePort:7000}]],
};
const terminalChecks = {
  "arp-router":["PC-A","bytes from 10.0.2.10"], "vlan-intervlan":["PC-A","bytes from 10.0.20.10"],
  "frag-basic":["PC-A","bytes from 10.0.2.10"], "static-multihop":["PC-A","bytes from 10.0.3.10"],
  "ip-lpm":["PC-A","bytes from 10.0.9.10"], "dhcp-dora":["Client","DHCPACK"], "nat-pat":["Inside-PC","bytes from 203.0.113.9"],
  "link-coding":["PC-A","bytes from 10.0.0.2"], "link-framing":["PC-A","bytes from 10.0.0.2"],
  "link-domains":["PC-A","bytes from 10.0.0.2"], "gs-filters":["PC-A","bytes from 192.168.1.20"], "gs-stepping":["PC-A","bytes from 192.168.1.20"],
  "nat-portforward":["Inside-PC","hello-from-outside"],
};
const routerChecks = new Set(["rip-split-horizon","rip-failure","ospf-adjacency","bgp-ebgp","bgp-ibgp","rip-metric","ospf-cost","bgp-path"]);
const browser = await chromium.launch({channel:"chrome"});
const failed = [];
try {
  for (const [id,activity] of Object.entries(exercises)) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
    const page = await browser.newPage({viewport:{width:1440,height:880}});
    page.setDefaultTimeout(14000);
    const errors = [];
    page.on("pageerror",error=>errors.push(error.message));
    try {
      assert.equal((await page.goto(`${base}/experiments/room/networks/${id}`,{waitUntil:"domcontentloaded",timeout:65000})).status(),200);
      await page.locator("[data-workbench-active] [data-workspace-switch]:enabled").waitFor();
      const node = await page.locator(`[data-workbench-active] [data-lesson="${id}"] iframe`).elementHandle();
      const frame = await node.contentFrame();
      await frame.waitForFunction(name=>window.__netsim?.get().st?.scenario?.id===name,activity);
      await frame.getByTestId("canvas").waitFor();
      const state = await frame.evaluate(()=>{
        const {st} = window.__netsim.get();
        return { nodes:Object.keys(st.nodes).length, links:Object.keys(st.links).length, time:st.time };
      });
      assert.ok(state.nodes >= 2 && state.links >= 1);
      if (routerChecks.has(activity)) {
        await frame.getByTestId("btn-turbo").click();
        await frame.waitForFunction(name=>{
          const {st,captures} = window.__netsim.get();
          const nodes = Object.values(st.nodes);
          const router = nodes.find(node=>node.name===(name==="bgp-path"?"R3-AS3":name==="bgp-ibgp"?"R2":"R1"));
          if (name.startsWith("bgp")) return router.routing.bgp.neighbors.some(neighbor=>neighbor.state==="established") && router.routing.bgp.rib.length>0;
          if (name.startsWith("ospf")) return Object.values(router.routing.ospf.neighbors).some(neighbor=>neighbor.state==="full") && Object.keys(router.routing.ospf.lsdb).length>=2;
          if (name==="rip-split-horizon") return Object.values(captures).some(frames=>frames.length>0) && router.routes.some(route=>route.kind==="rip");
          return router.routes.some(route=>route.kind==="rip");
        },activity);
        console.log("PASS",id,"simulated routing state changed");
      }
      if (commandChecks[activity]) {
        const commands = commandChecks[activity];
        await frame.evaluate(({commands,setup})=>{
          const sim=window.__netsim.get();
          for (const [name,message] of setup) {
            const node=Object.values(sim.st.nodes).find(node=>node.name===name);
            if (!node) throw Error(`Missing simulator node ${name}`);
            sim.send({...message,node:node.id});
          }
          for (const [name,line] of commands) {
            const node=Object.values(sim.st.nodes).find(node=>node.name===name);
            if (!node) throw Error(`Missing simulator node ${name}`);
            sim.send({type:"runCmd",node:node.id,line});
          }
        },{commands,setup:configure[activity] ?? []});
        await frame.getByTestId("btn-turbo").click();
        await frame.waitForFunction(time=>window.__netsim.get().st.time>time,state.time);
        if (terminalChecks[activity]) {
          await frame.waitForFunction(([host,entry])=>Object.values(window.__netsim.get().st.nodes).find(node=>node.name===host).terminal.some(line=>line.includes(entry)),terminalChecks[activity]);
          if (activity === "frag-basic") assert.ok(await frame.evaluate(()=>Object.values(window.__netsim.get().st.nodes).find(node=>node.name==="Server").counters.reasmOk>0));
          if (activity === "dhcp-dora") assert.ok(await frame.evaluate(()=>Object.values(window.__netsim.get().st.nodes).find(node=>node.name==="Client").ifaces[0].ip!==null));
          if (activity === "link-domains") {
            await frame.waitForFunction(()=>Object.values(window.__netsim.get().captures).filter(packets=>packets.length).length>=2);
          }
          console.log("PASS",id,"simulated endpoint responded");
        } else if (activity === "udp-unreachable") {
          await frame.waitForFunction(()=>Object.values(window.__netsim.get().st.nodes).find(node=>node.name==="Client").terminal.some(line=>/refused|unreachable/i.test(line)));
          console.log("PASS",id,"simulated ICMP port-unreachable returned");
        } else if (activity === "sw-aging") {
          await frame.waitForFunction(()=>Object.values(window.__netsim.get().st.nodes).some(node=>Object.keys(node.macTable ?? {}).length===2));
          console.log("PASS",id,"two forwarding entries learned");
        } else if (activity === "dns-caching") {
          await frame.waitForFunction(()=>Object.values(window.__netsim.get().st.nodes).find(node=>node.name==="Client").terminal.some(line=>line.includes("93.184.216.34")));
          assert.ok(await frame.evaluate(()=>Object.values(window.__netsim.get().st.nodes).some(node=>Object.keys(node.dnsCache ?? {}).length)));
          console.log("PASS",id,"client resolved the name and populated the cache");
        } else {
          await frame.waitForFunction(()=>Object.values(window.__netsim.get().captures).some(frames=>frames.length));
          const total = await frame.evaluate(()=>Object.values(window.__netsim.get().captures).flat().length);
          console.log("PASS",id,state.nodes,"nodes",total,"captured frames");
        }
      } else if (!routerChecks.has(activity)) console.log("PASS",id,state.nodes,"nodes",state.links,"links; native scenario opened");
      assert.deepEqual(errors,[]);
    } catch(error) { failed.push(id);console.error("FAIL",id,error.message,errors); }
    finally { await page.close(); }
  }
  assert.deepEqual(failed,[]);
} finally { await browser.close(); }
