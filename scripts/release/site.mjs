import {readFileSync} from "node:fs";
import {spawn} from "node:child_process";

const bridgeToken = readFileSync("/run/bridge/token", "utf8").trim();
if (!/^[a-f0-9]{64}$/.test(bridgeToken)) throw new Error("LibreChat bridge token is invalid");
process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = bridgeToken;
// Next sees Docker's bridge gateway as the peer for loopback-published host ports.
const route = readFileSync("/proc/net/route","utf8").split("\n").map(row => row.trim().split(/\s+/)).find(parts => parts[1] === "00000000");
if (route && /^[0-9a-f]{8}$/i.test(route[2])) process.env.ALGOVERSE_DOCKER_GATEWAY = [...Buffer.from(route[2],"hex")].reverse().join(".");
if(!process.env.ALGOVERSE_RESOURCE_READ_URL){
 const password=readFileSync("/run/reader/password","utf8").trim();
 process.env.ALGOVERSE_RESOURCE_READ_URL="postgresql://algoverse_resources_reader:"+encodeURIComponent(password)+"@resources:5432/algoverse_resources";
}
const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","0.0.0.0","--port","3000"],{stdio:"inherit"});
for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>child.kill(sig));
child.on("exit",code=>process.exit(code??0));
