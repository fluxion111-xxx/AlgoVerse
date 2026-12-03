import type { ProgramStep } from "@/lib/experiments/programRunner";

// Addresses are meaningful only within this trace frame, never across runs.
export function ProgramReferences({ step, python, english, heapPhase }: {
  step: ProgramStep; python: boolean; english: boolean; heapPhase?: "before" | "allocated" | "released";
}) {
  const groups = new Map<string, { sources: {label:string; slot?:string}[]; owners: string[]; cells?: string[] }>();
  const entries = step.frames.flatMap((frame, index) => frame.variables.map(variable => ({
    label: `${frame.name}[${step.frames.length - index}].${variable.name}`, variable
  })));
  for (const {label, variable} of entries) {
    const address = python ? variable.address : variable.target;
    if (!address || address === "0x0") continue;
    const group = groups.get(address) ?? {sources: [], owners: []};
    group.sources.push({label,slot:python ? undefined : variable.address});
    if (python) group.cells = variable.items;
    else group.owners = entries.filter(entry => entry.variable.address === address).map(entry => entry.label);
    groups.set(address, group);
  }
  if (!groups.size && !heapPhase) return null;
  return <figure className="program-reference-map" data-program-references>
    <figcaption>{english ? "References at this step" : "本步引用关系"}</figcaption>
    {heapPhase && <p className="trace-heap-phase" data-heap-phase={heapPhase}>{
      english ? {before:"Before allocation",allocated:"Allocated block",released:"Block released"}[heapPhase]
        : {before:"分配前",allocated:"堆块已分配",released:"堆块已释放"}[heapPhase]}</p>}
    {[...groups].map(([address, group]) => <div className="program-reference-row" key={address}>
      <div>{group.sources.map(source => <div key={source.label} className="trace-address-slot">
        <code>{source.label}</code>{source.slot && <small>{source.slot}</small>}</div>)}</div>
      <span aria-label={english ? "points to" : "指向"}>→</span>
      <div className="trace-address-slot"><code>{address}</code>{group.owners.length > 0 && <small>{group.owners.join(" · ")}</small>}
        {group.cells?.length ? <div className="program-memory-items">{group.cells.map((cell,i) => <code key={i}>{cell}</code>)}</div> : null}</div>
    </div>)}
  </figure>;
}
