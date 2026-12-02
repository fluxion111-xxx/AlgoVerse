export const gateTypes = ["Input","Output","And","Or","Xor","Not"] as const;
export type GateType = typeof gateTypes[number];
export type GateNode = {id:string; type:GateType; x:number; y:number};
export type Wire = [string,string,number];
export type Netlist = {nodes:GateNode[]; wires:Wire[]};
export const inputCount = (type:GateType) => type === "Input" ? 0 : type === "Output" || type === "Not" ? 1 : 2;

export function parseNetlist(source:string, complete = true):Netlist {
  if (typeof source !== "string" || source.length > 2048) throw Error("电路最多 2048 字符。");
  const data = JSON.parse(source) as Netlist;
  if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.wires) || data.nodes.length > 18 || data.wires.length > 32) throw Error("电路规模超限。");
  const nodes = new Map<string,GateNode>();
  for (const n of data.nodes) {
    if (!n || typeof n.id !== "string" || !/^[a-z][a-z0-9]{0,11}$/.test(n.id) || n.id in Object.prototype || nodes.has(n.id) ||
        !gateTypes.includes(n.type) || ![n.x,n.y].every(v=>Number.isInteger(v) && v>=0 && v<=100)) throw Error("门的编号或坐标无效。");
    nodes.set(n.id,{id:n.id,type:n.type,x:n.x,y:n.y});
  }
  const inputs = [...nodes.values()].filter(n=>n.type==="Input").length;
  const outputs = [...nodes.values()].filter(n=>n.type==="Output").length;
  if (inputs>3 || outputs>2 || complete && (!inputs || !outputs)) throw Error("请用 1–3 入、1–2 出。");
  const ports = new Set<string>();
  const edges = new Map<string,string[]>();
  const wires:Wire[] = [];
  for (const wire of data.wires) {
    if (!Array.isArray(wire) || wire.length !== 3) throw Error("连线格式有误。");
    const [a,b,port] = wire;
    const left = nodes.get(a), right = nodes.get(b);
    if (!left || !right || left.type==="Output" || !Number.isInteger(port) || port<0 || port>=inputCount(right.type) ||
        ports.has(b+"/"+port)) throw Error("请检查输入端连线。");
    ports.add(b+"/"+port);
    edges.set(a,[...(edges.get(a) || []),b]);
    wires.push([a,b,port]);
  }
  const path = new Set<string>(), seen = new Set<string>();
  function visit(id:string) {
    if (path.has(id)) throw Error("组合电路不能成环。");
    if (seen.has(id)) return;
    path.add(id);
    for (const next of edges.get(id) || []) visit(next);
    seen.add(id); path.delete(id);
  }
  for (const node of nodes.values()) {
    visit(node.id);
    if (complete) for(let i=0;i<inputCount(node.type);i++) {
      if (!ports.has(node.id+"/"+i)) throw Error("请接好 "+node.id+" 的输入端。");
    }
  }
  return {nodes:[...nodes.values()],wires};
}
