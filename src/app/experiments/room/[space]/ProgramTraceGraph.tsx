import { useEffect, useId, useMemo, useRef } from "react";
import { graphlib, layout } from "@dagrejs/dagre";
import type { ProgramStep } from "@/lib/experiments/programRunner";

type Node = {
  id: string; label: string; detail: string; step: number;
  kind: "decision" | "line" | "call"; active: boolean; returned?: boolean; future?: boolean;
};
type Edge = { from: string; to: string; active?: boolean; future?: boolean; back?: boolean };

function flowGraph(steps: ProgramStep[], at: number, source: string, en: boolean) {
  const nodes = new Map<string, Node>();
  const edges = new Map<string, Edge>();
  const lines = source.split("\n");
  const key = (item: ProgramStep) => item.frames[0]?.name + ":" + item.line;
  const start = Math.max(0, at - 13);
  const end = Math.min(steps.length, at + 5);
  for (let index = start; index < end; index++) {
    const step = steps[index];
    const id = key(step);
    const code = lines[step.line - 1]?.trim() ?? "";
    const decision = /^(?:if|elif|else if|for|while|switch)\b/.test(code);
    const existing = nodes.get(id);
    if (!existing || (index <= at && !existing.active)) nodes.set(id, {
      id, label: code || (en ? "Captured step" : "采样步骤"), detail: (en ? "Line " : "第 ") + step.line + (en ? "" : " 行"),
      step: index, kind: decision ? "decision" : "line", active: index === at, future: index > at,
    });
    if (index === start) continue;
    const from = key(steps[index - 1]);
    const edgeId = JSON.stringify([from,id]);
    const previous = edges.get(edgeId);
    if (previous?.active || (index > at && previous && !previous.future)) continue;
    edges.set(edgeId, { from, to:id, active:index === at, future:index > at,
      back: steps[index - 1].frames[0]?.name === step.frames[0]?.name && step.line <= steps[index - 1].line });
  }
  return {nodes:[...nodes.values()], edges:[...edges.values()]};
}

function callGraph(steps: ProgramStep[], at: number, en: boolean) {
  const all: (Node & {parent?: string; arguments: string})[] = [];
  let path: typeof all = [];
  let returned = new Set<string>();
  for (let index = 0; index <= at; index++) {
    const next: typeof all = [];
    steps[index].frames.slice().reverse().forEach((frame, depth) => {
      const parent = next[depth - 1]?.id;
      let node = path[depth];
      if (!node || node.label !== frame.name || node.parent !== parent) {
        const values = frame.variables.slice(0,3).map(variable => variable.name + "=" + variable.value).join(" · ");
        node = { id:String(all.length), label:frame.name, detail: values, arguments: values, step:index, kind:"call", parent, active:false };
        all.push(node);
      }
      next.push(node);
    });
    if (index === at) returned = new Set(path.filter(node => !next.includes(node)).map(node => node.id));
    path = next;
  }
  const branch = new Set(path);
  const recent = new Set(all.slice(-18));
  const shown = all.filter(node => branch.has(node) || recent.has(node));
  const shownIds = new Set(shown.map(node => node.id));
  return {
    nodes: shown.map(node => ({ ...node, label: node.label === "<module>" ? (en ? "Program" : "主程序") : node.label,
      detail: node.arguments || (en ? "Step " : "第 ") + (node.step + 1) + (en ? "" : " 步"),
      active:branch.has(node), returned:returned.has(node.id) })),
    edges: shown.flatMap(node => node.parent && shownIds.has(node.parent) ? [{from:node.parent,to:node.id,active:branch.has(node)}] : []),
  };
}

export function ProgramTraceGraph({steps, at, source, mode, en, onStep}: {
  steps: ProgramStep[]; at: number; source: string; mode: "flow" | "calls"; en: boolean; onStep: (step:number)=>void;
}) {
  const graph = useMemo(() => {
    const data = mode === "flow" ? flowGraph(steps,at,source,en) : callGraph(steps,at,en);
    const model = new graphlib.Graph();
    const nodeWidth = mode === "flow" ? 142 : 126;
    const nodeHeight = mode === "flow" ? 60 : 56;
    const layoutByDepth = mode === "calls" && data.edges.some((edge,index) => data.edges.slice(0,index).some(prior => prior.from === edge.from));
    model.setGraph({rankdir:layoutByDepth ? "TB" : "LR", ranksep:26, nodesep:18, marginx:10, marginy:15});
    model.setDefaultEdgeLabel(() => ({}));
    for (const node of data.nodes) model.setNode(node.id,{width:nodeWidth,height:nodeHeight});
    for (const edge of data.edges) model.setEdge(edge.from,edge.to,{});
    layout(model);
    return {
      width: Math.ceil(model.graph().width ?? nodeWidth), height: Math.ceil(model.graph().height ?? nodeHeight),
      nodes: data.nodes.map(node => ({...node,...model.node(node.id)})),
      edges: data.edges.map(edge => ({...edge,points:model.edge(edge.from,edge.to).points})),
    };
  }, [steps,at,source,mode,en]);
  const marker = useId().replace(/[^a-z0-9_-]/gi,"");
  const viewport = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mode !== "flow") return;
    const area = viewport.current;
    const node = current.current;
    if (area && node && (node.offsetLeft < area.scrollLeft || node.offsetLeft + node.offsetWidth > area.scrollLeft + area.clientWidth)) {
      area.scrollLeft = Math.max(0,node.offsetLeft - area.clientWidth * .28);
    }
  }, [at,mode]);
  return <figure className="program-trace-graph">
    <figcaption>
      <strong>{mode === "flow" ? (en ? "Observed paths" : "执行路径") : (en ? "Observed calls" : "调用与返回")}</strong>
      <small>{mode === "flow" ? (en ? "Dashed lines mark upcoming or returning paths." : "虚线表示回跳或后续路径。")
        : (en ? "Select a node to revisit its call." : "点节点，回看调用。")}</small>
    </figcaption>
    <div className="program-trace-scroll" ref={viewport}>
      <div className="program-trace-layout" style={{width:graph.width,height:graph.height}}>
        <svg width={graph.width} height={graph.height} aria-hidden="true">
          <defs><marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0 0L8 4L0 8z" fill="context-stroke" />
          </marker></defs>
          {graph.edges.map(edge => <polyline key={JSON.stringify([edge.from,edge.to])}
            points={edge.points.map(point => `${point.x},${point.y}`).join(" ")} markerEnd={`url(#${marker})`}
            data-active={!!edge.active} data-dashed={"back" in edge && edge.back || "future" in edge && edge.future || undefined} />)}
        </svg>
        {graph.nodes.map(node => <button key={node.id} type="button" onClick={() => onStep(node.step)}
          ref={node.active && mode === "flow" ? current : undefined} aria-current={node.active ? "step" : undefined}
          data-graph-node={node.id} data-kind={node.kind} data-returned={node.returned || undefined}
          data-future={node.future || undefined} title={node.label+" · "+node.detail}
          style={{left:node.x-node.width/2,top:node.y-node.height/2,width:node.width,height:node.height}}>
          <small>{node.returned ? (en ? "Returned" : "刚返回") : node.detail}</small><code>{node.label}</code>
        </button>)}
      </div>
    </div>
  </figure>;
}
