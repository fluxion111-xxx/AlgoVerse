import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import {fileURLToPath} from "node:url";
import { chromium } from "playwright-core";

const root = new URL("../public/professional/circuits/course/",import.meta.url);
const templates = {};
for (const filename of ["digital-parity","digital-demorgan"]) {
  const source = JSON.parse(await readFile(new URL(filename+".json",root),"utf8"));
  const circuit = source.circuits["1"];
  for (const item of circuit.netlist.components) templates[item.type] = { item, layout: circuit.layout[item.id] };
}
const flipProject = JSON.parse(await readFile(new URL("digital-dff-sampling.json",root),"utf8"));
const flipCircuit = Object.values(flipProject.circuits)[0];
const flip = flipCircuit.netlist.components.find(item=>item.type==="DflipFlop");
templates.DflipFlop={item:flip,layout:flipCircuit.layout[flip.id]};
const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function build(id, inputs, outputs, design, routed) {
  const components = [], connections = new Map(), layout = {};
  const counts = new Map();
  const pinHeights = new Set();
  function component(type, label, x, y) {
    const template = templates[type];
    const count = counts.get(type) ?? 0;
    counts.set(type,count+1);
    const item = { ...structuredClone(template.item), id:type+"_"+count, label };
    if (type === "Input" || type === "Output") {
      const pin = item.properties.constructorParamaters[2];
      pin.id = item.id;
      pin.y = (count+1)*20;
    }
    components.push(item);
    if (routed?.exclusiveTracks) {
      const offsets = Object.values(template.layout.portPositions).map(port => port.y);
      while (offsets.some(offset => pinHeights.has(y + offset))) y += 10;
      offsets.forEach(offset => pinHeights.add(y + offset));
    }
    layout[item.id] = {...template.layout,x:x+180,y};
    return item.id;
  }
  const entries = inputs.map((name,index)=>component("Input",name,90,routed?.inputs[index] ?? 120+index*95)+".output1");
  const exits = outputs.map((name,index)=>component("Output",name,730,routed?.outputs[index] ?? 120+index*95)+".inp1");
  function connect(source, target) {
    const net = connections.get(source) ?? new Set([source]);
    net.add(target);
    connections.set(source,net);
  }
  function gate(type, name, x, y, ...sources) {
    const id = component(type+"Gate",name,x,y);
    for (const [index,source] of sources.entries()) connect(source,id+"."+(type==="Not"?"inp1":"inp_"+index));
    return id+".output1";
  }
  function register(label,index,clock) {
    const id=component("DflipFlop",label,420,95*(inputs.length+index+1));
    connect(clock,id+".clockInp");
    return {pin:id+".qOutput",write:source=>connect(source,id+".dInp")};
  }
  design(entries,(index,signal)=>connect(signal,exits[index]),gate,register);
  const nets = Array.from(connections.values(),(pins,index)=>({id:"net_"+index,bitWidth:1,connections:[...pins]}));
  const used = new Set();
  function port(address) {
    const [id,name] = address.split(".");
    const {x,y,portPositions} = layout[id];
    return {x:x+portPositions[name].x,y:y+portPositions[name].y};
  }
  const intermediateNodes = {};
  if (routed) for (const net of nets) {
    const [source,...targets] = net.connections;
    const start = port(source);
    const end = Math.min(...targets.map(target=>port(target).x));
    let lane = Math.floor((start.x+end)/20)*10;
    if (/^digital-(final|cap)-/.test(id) && inputs[0]==="CLK") {
      const forbidden=new Set(Object.values(layout).flatMap(c=>Object.values(c.portPositions).map(p=>c.x+p.x)));
      while(forbidden.has(lane)||used.has(lane))lane+=10;
    }
    while (used.has(lane)) lane += routed.exclusiveTracks ? 2 : 10;
    used.add(lane);
    const byHeight = new Map();
    for (const address of [source,...targets]) {
      const height = port(address).y;
      byHeight.set(height, [...(byHeight.get(height) ?? []), address]);
    }
    const heights = [...byHeight.keys()].sort((a,b)=>a-b);
    const nodes = heights.map(y=>({x:lane,y}));
    const segments = heights.flatMap((y,index)=>byHeight.get(y).map(address=>[address,index]));
    for (let index=1;index<nodes.length;index++) segments.push([index-1,index]);
    intermediateNodes[net.id] = {nodes,connections:segments};
  }
  const circuit = {
    canonicalHash:"0".repeat(64), projectMetadata:{name:id,restrictedElementsUsed:[]},
    netlist:{components,nets}, layout:{subcircuitSymbol:{width:50,height:100,titleX:0,titleY:0,titleEnabled:false},...layout,
      ...(routed ? {intermediateNodes} : {})},
    visual:{canvas:{scale:1,ox:15,oy:25}},
    verilogMetadata:{isVerilogCircuit:false,isMainCircuit:false,code:"",subCircuitScopeIds:[]},
  };
  return {formatVersion:"v1",canonicalHash:hash([circuit.canonicalHash]),
    projectMetadata:{name:id,timePeriod:500,clockEnabled:true,focussedCircuit:"1",orderedTabs:["1"]},circuits:{"1":circuit}};
}

const cases = {
  "digital-address-decode": build("digital-address-decode",["A₁","A₀"],["Y₀","Y₁","Y₂","Y₃"],([a,b],out,gate)=>{
    const na = gate("Not","¬A₁",240,90,a), nb = gate("Not","¬A₀",240,330,b);
    [[na,nb],[na,b],[a,nb],[a,b]].forEach(([left,right],index)=>out(index,gate("And","D"+index,490,[160,270,390,510][index],left,right)));
  },{inputs:[120,240],outputs:[200,310,440,550]}),
  "digital-priority-encode": build("digital-priority-encode",["I₂","I₁","I₀"],["MSB","LSB","Valid"],([a,b,c],out,gate)=>{
    out(0,a);
    const na = gate("Not","¬I₂",230,90,a);
    out(1,gate("And","I₁ wins",440,260,na,b));
    const low = gate("Or","I₁ or I₀",370,420,b,c);
    out(2,gate("Or","Any",540,480,a,low));
  },{inputs:[120,240,360],outputs:[180,300,540]}),
  "digital-gray-transition": build("digital-gray-transition",["B₃","B₂","B₁","B₀"],["G₃","G₂","G₁","G₀"],(bits,out,gate)=>{
    out(0,bits[0]);
    for (let index=1;index<bits.length;index++) out(index,gate("Xor","G"+(3-index),410,120+index*95,bits[index-1],bits[index]));
  }),
  "digital-prefix-compare": build("digital-prefix-compare",["A₁","A₀","B₁","B₀"],["A > B","A = B"],([a,b,c,d],out,gate)=>{
    const highDifference = gate("Xor","High difference",270,120,a,c);
    const lowDifference = gate("Xor","Low difference",270,310,b,d);
    const equalHigh = gate("Not","High equal",390,120,highDifference);
    const equalLow = gate("Not","Low equal",390,310,lowDifference);
    const invertHigh = gate("Not","¬B₁",260,210,c);
    const invertLow = gate("Not","¬B₀",260,390,d);
    const highWins = gate("And","High wins",375,210,a,invertHigh);
    const lowWins = gate("And","Low wins",375,390,b,invertLow);
    const tieBreak = gate("And","Low decides",505,255,equalHigh,lowWins);
    out(0,gate("Or","Greater",625,120,highWins,tieBreak));
    out(1,gate("And","Equal",625,215,equalHigh,equalLow));
  }),
};

function addProject(name, inputs, outputs, design) {
  cases[name] = build(name, inputs, outputs, (pins, out, gate, register) => {
    const stages = new Map();
    const at = (stage, type, label, ...sources) => {
      const row = stages.get(stage) ?? 0;
      stages.set(stage, row + 1);
      return gate(type, label, 165 + stage * 100, 100 + row * 90 + stage * 10, ...sources);
    };
    design(pins, out, at, register);
  }, {
    exclusiveTracks: true,
    inputs: inputs.map((_, index) => 70 + index * 90),
    outputs: outputs.map((_, index) => 135 + index * 95),
  });
}

addProject("digital-borrow", ["A","B","Borrow in"], ["Difference","Borrow out"], ([a,b,c], out, g) => {
  const same = g(0,"Xor","A xor B",a,b), na = g(0,"Not","¬A",a);
  out(0,g(1,"Xor","Difference",same,c));
  const borrow = g(1,"And","¬A · B",na,b), equal = g(1,"Not","A = B",same);
  const propagated = g(2,"And","Propagate borrow",equal,c);
  out(1,g(3,"Or","Borrow out",borrow,propagated));
});
addProject("digital-nand-basis", ["A","B"], ["XOR"], ([a,b], out, g) => {
  const nand = (stage, label, x, y) => g(stage+1,"Not",label,g(stage,"And","AND",x,y));
  const first=nand(0,"NAND 1",a,b), left=nand(2,"NAND 2",a,first), right=nand(2,"NAND 3",b,first);
  out(0,nand(4,"NAND 4",left,right));
});
addProject("digital-carry-lookahead", ["A₁","A₀","B₁","B₀","C in"], ["C₁","C₂"], ([a,b,c,d,e], out, g) => {
  const low = g(0,"Xor","P0",b,d), high = g(0,"Xor","P1",a,c);
  const lowGen = g(0,"And","G0",b,d), highGen = g(0,"And","G1",a,c);
  const lowPath = g(1,"And","P0 C0",low,e);
  out(0,g(2,"Or","G0 + P0 C0",lowGen,lowPath));
  const highLowGen = g(1,"And","P1 G0",high,lowGen), both = g(1,"And","P1 P0",high,low);
  const propagated = g(2,"And","P1 P0 C0",both,e);
  out(1,g(4,"Or","C2",g(3,"Or","Generated",highGen,highLowGen),propagated));
});
addProject("digital-signed-overflow", ["A₁","A₀","B₁","B₀"], ["S₁","S₀","Unsigned carry","Signed overflow"], ([a,b,c,d], out, g) => {
  const carry = g(0,"And","C1",b,d), p = g(0,"Xor","P1",a,c);
  out(1,g(0,"Xor","S0",b,d));
  out(0,g(1,"Xor","S1",p,carry));
  const high = g(0,"And","G1",a,c), extra = g(1,"And","P1 C1",p,carry);
  const carryOut = g(2,"Or","C2",high,extra);
  out(2,carryOut); out(3,g(3,"Xor","C1 xor C2",carry,carryOut));
});
addProject("digital-carry-save", ["A₁","A₀","B₁","B₀","C₁","C₀"], ["S₁","S₀","Carry ×4","Carry ×2"], ([a,b,c,d,e,f], out, g) => {
  for (const [column, [x,y,z]] of [[b,d,f],[a,c,e]].entries()) {
    const p = g(0,"Xor","P"+column,x,y);
    out(1-column,g(1,"Xor","Sum "+column,p,z));
    out(3-column,g(2,"Or","Carry "+column,g(0,"And","Generate "+column,x,y),g(1,"And","Propagate "+column,p,z)));
  }
});
addProject("digital-popcount", ["A","B","C","D"], ["Count 4","Count 2","Count 1"], ([a,b,c,d], out, g) => {
  const lowA=g(0,"Xor","A+B low",a,b), highA=g(0,"And","A+B high",a,b);
  const lowB=g(0,"Xor","C+D low",c,d), highB=g(0,"And","C+D high",c,d);
  const lowCarry=g(1,"And","Carry 1",lowA,lowB), highP=g(1,"Xor","High propagate",highA,highB);
  out(2,g(1,"Xor","Count bit 0",lowA,lowB));
  out(1,g(2,"Xor","Count bit 1",highP,lowCarry));
  out(0,g(3,"Or","Count bit 2",g(1,"And","High generate",highA,highB),g(2,"And","Propagate",highP,lowCarry)));
});
addProject("digital-saturating-add", ["A₁","A₀","B₁","B₀"], ["Wrap high","Wrap low","Clamp high","Clamp low"], ([a,b,c,d], out, g) => {
  const carry=g(0,"And","C1",b,d), highP=g(0,"Xor","P1",a,c), low=g(0,"Xor","S0",b,d);
  const high=g(1,"Xor","S1",carry,highP);
  const overflow=g(2,"Or","Overflow",g(0,"And","G1",a,c),g(1,"And","Propagate",carry,highP));
  out(0,high); out(1,low);
  out(2,g(3,"Or","Clamp high",overflow,high)); out(3,g(3,"Or","Clamp low",overflow,low));
});
addProject("digital-conditional-negation", ["X₁","X₀","Negate"], ["Y₁","Y₀"], ([a,b,negate], out, g) => {
  const flip = g(0,"And","Flip high only when low = 1",negate,b);
  out(0,g(1,"Xor","High",a,flip));
  out(1,b);
});
addProject("digital-logic-select", ["A","B","Mode"], ["Result"], ([a,b,mode], out, g) => {
  const and = g(0,"And","A AND B",a,b), xor = g(0,"Xor","A XOR B",a,b);
  const selectAnd = g(1,"And","AND selected",and,g(0,"Not","Mode 0",mode));
  const selectXor = g(1,"And","XOR selected",xor,mode);
  out(0,g(2,"Or","Result",selectAnd,selectXor));
});
addProject("digital-complement-check", ["A","B","C","D"], ["Equal","Complement"], ([a,b,c,d], out, g) => {
  const high=g(0,"Xor","High differs",a,c), low=g(0,"Xor","Low differs",b,d);
  out(0,g(2,"Not","No differing bits",g(1,"Or","Any difference",high,low)));
  out(1,g(1,"And","Every bit differs",high,low));
});

const { buildSecondCircuits } = await import("./second-circuit-projects.mjs");
buildSecondCircuits(addProject);
const {buildFinalCircuits}=await import("./final-circuit-projects.mjs");
buildFinalCircuits(addProject);
const browser = await chromium.launch({channel:"chrome"});
const page = await browser.newPage();
// ELK uses a dedicated worker during offline authoring. Serve only bundled simulator assets.
const circuitAssets = new URL("../public/professional/circuits/",import.meta.url);
const assetServer = createServer(async(req,res)=>{
  const path = new URL(req.url,"http://localhost").pathname;
  if (!path.startsWith("/professional/circuits/")) {res.writeHead(404).end();return;}
  const target = new URL(path.slice("/professional/circuits/".length),circuitAssets);
  if(!target.href.startsWith(circuitAssets.href)){res.writeHead(404).end();return;}
  try {const data=await readFile(fileURLToPath(target)); const type=path.endsWith(".js")?"application/javascript":path.endsWith(".html")?"text/html":path.endsWith(".css")?"text/css":"application/octet-stream";res.writeHead(200,{"Content-Type":type}).end(data);} catch {res.writeHead(404).end();}
});
await new Promise(resolve=>assetServer.listen(0,"127.0.0.1",resolve));
try {
  await page.goto("http://127.0.0.1:"+assetServer.address().port+"/professional/circuits/index.html");
  await page.waitForFunction(()=>window.importCanonical && window.globalScope);
  for (const [id,project] of Object.entries(cases)) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
    const sequential = /^digital-(final|cap)-/.test(id) && project.circuits["1"].netlist.components.some(c=>c.type==="DflipFlop");
    const check = page.waitForEvent("console",{ predicate: message=>message.text().includes("actual hash:") });
    const result = await page.evaluate(init=>window.importCanonical(init),project);
    const scope = (await check).text().match(/actual hash:\s*([a-f0-9]{64})/i)?.[1];
    if (!scope) throw Error(id+": "+JSON.stringify(result));
    project.circuits["1"].canonicalHash = scope;
    project.canonicalHash = hash([scope]);
    const verified = await page.evaluate(init=>window.importCanonical(init),project);
    if (!verified.success) throw Error(id+": "+JSON.stringify(verified));
    if (sequential) {
      project.circuits["1"].layout = await page.evaluate(async ({netlist})=>{
        const {generateElkLayout} = await import("/professional/circuits/assets/autoLayout-CBBglKms.js");
        const instances = new Map(netlist.components.map(c=>[c.id,globalScope[c.type][Number(c.id.split("_").at(-1))]]));
        return generateElkLayout(netlist.components,netlist.nets,instances);
      },project.circuits["1"]);
      const coordinates=Object.values(project.circuits["1"].layout).filter(p=>typeof p.x==="number");
      project.circuits["1"].visual.canvas={ox:270,oy:110,scale:Math.min(1,760/Math.max(...coordinates.map(p=>p.x)),450/Math.max(...coordinates.map(p=>p.y)))};
      const result=await page.evaluate(p=>window.importCanonical(p),project);
      if(!result.success)throw Error(JSON.stringify(result));
    }
    const saved = project;
    await writeFile(new URL(id+".json",root),JSON.stringify(saved,null,2)+"\n");
    console.log("CircuitVerse verified",id);
  }
} finally { await browser.close(); assetServer.close(); }
