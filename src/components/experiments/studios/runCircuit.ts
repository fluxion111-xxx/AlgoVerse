import simulator from "./digitaljs.cjs";
import { parseNetlist, inputCount } from "../../../lib/labTasks/netlist";
import type { RuntimeTrial } from "../../../lib/runtimeTrial";

type Circuit = {
  setInput(id:string,value:unknown):void; getOutput(id:string):{toNumber:()=>number};
  findDeviceByLabel(id:string):{get:(name:string)=>{out:{toBin:()=>string}}};
  hasPendingEvents:boolean; tick:number; updateGatesNext():void; shutdown():void; hasWarnings():boolean;
};
const {HeadlessCircuit,Vector3vl}=simulator as {HeadlessCircuit:new(data:object)=>Circuit;Vector3vl:{fromBool:(v:boolean)=>unknown}};

const expected: Record<string,{inputs:string[]; outputs:string[]; evaluate:(v:Record<string,number>)=>number[]}> = {
  "digital-full-adder":{inputs:["a","b","cin"],outputs:["sum","carry"],evaluate:({a,b,cin})=>[(a+b+cin)%2,Math.floor((a+b+cin)/2)]},
  "digital-mux":{inputs:["a","b","s"],outputs:["y"],evaluate:({a,b,s})=>[s ? b : a]},
  "digital-demorgan":{inputs:["a","b"],outputs:["y"],evaluate:({a,b})=>[a&&b?0:1]},
};
export function runCircuit(source:string,bits:string,taskId:string):RuntimeTrial {
  if (!Object.hasOwn(expected,taskId)) throw Error("未知实验。");
  const net = parseNetlist(source);
  const inputs = net.nodes.filter(n=>n.type==="Input").map(n=>n.id);
  const outputs = net.nodes.filter(n=>n.type==="Output").map(n=>n.id);
  const gates = net.nodes.filter(n=>n.type!=="Input" && n.type!=="Output").map(n=>n.id);
  if (typeof bits !== "string" || !/^[01]{1,3}$/.test(bits) || bits.length !== inputs.length) throw Error("输入位数不符。");
  const rules = expected[taskId];
  const comparable = rules.inputs.length === inputs.length && rules.outputs.length === outputs.length &&
    rules.inputs.every(id=>inputs.includes(id)) && rules.outputs.every(id=>outputs.includes(id));
  const devices = Object.fromEntries(net.nodes.map(n=>[n.id,{type:n.type,label:n.id}]));
  const connectors = net.wires.map(([from,to,port])=>{
    const node=net.nodes.find(n=>n.id===to)!;
    return {from:{id:from,port:"out"},to:{id:to,port:inputCount(node.type)===1?"in":"in"+(port+1)}};
  });
  const circuit = new HeadlessCircuit({devices,connectors,subcircuits:{}});
  try {
    let passed=0;
    const steps:string[][]=[];
    const metrics:RuntimeTrial["metrics"]={};
    for(let i=0;i<2**inputs.length;i++){
      const combo=i.toString(2).padStart(inputs.length,"0");
      inputs.forEach((id,j)=>circuit.setInput(id,Vector3vl.fromBool(combo[j]==="1")));
      let events=0;
      while(circuit.hasPendingEvents && events++<64) circuit.updateGatesNext();
      if(circuit.hasWarnings() || circuit.hasPendingEvents) throw Error("电路未稳定。");
      const values=outputs.map(id=>circuit.getOutput(id).toNumber());
      const reference=rules.evaluate(Object.fromEntries(inputs.map((id,j)=>[id,Number(combo[j])])));
      const match=comparable && rules.outputs.every((id,j)=>values[outputs.indexOf(id)]===reference[j]);
      if(match) passed++;
      if(combo===bits) outputs.forEach((id,j)=>{metrics[id]=values[j]});
      const levels = gates.map(id=>circuit.findDeviceByLabel(id).get("outputSignals").out.toBin());
      steps.push([...combo,...values.map(String),comparable?match?"符合":"不符":"自定义端口",...levels]);
    }
    metrics["真值表匹配"]=comparable ? passed+"/"+steps.length : "自定义端口";
    return {parameters:{source,bits},metrics,steps,columns:[...inputs,...outputs,"对照",...gates],runtimeVersion:"DigitalJS 0.14.2"};
  } finally { circuit.shutdown(); }
}
