"use client";
import { experimentEvidence } from "@/lib/experiments/evidence";
import { useTaskObservation } from "@/lib/experiments/taskObservation";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { SimulationWorkbench, SimulationResultReplay } from "@/components/experiments/SimulationParameters";
import { PathfindingMapEditor, SavedPathfindingReplay } from "@/components/PathfindingWorkbench";
import { pathfindingEngine,type EngineId,type ExperimentConfig } from "@/lib/experimentEngines";
import type { ExperimentRun } from "@/lib/server/experimentRecords";

function RunControl({prediction}:{prediction?:string}) {
  const {pending}=useFormStatus();
  return <><label>我的猜想<textarea name="hypothesis" rows={2} maxLength={300} defaultValue={prediction} placeholder="你觉得哪项会变？"/></label>
    <button type="submit" disabled={pending}>{pending?"计算中…":"运行一轮 →"}</button></>;
}
export function EngineStation({engineId,initial,run,sessionId,revision,runId,action,archived}:{
  engineId:EngineId;initial:ExperimentConfig;run:ExperimentRun|null;sessionId?:string;revision?:number;runId:string;
  action:(form:FormData)=>Promise<void>;archived:boolean;
}) {
  const [map,setMap]=useState("walls" in initial ? {start:initial.start,goal:initial.goal,walls:initial.walls} : null);
  const [parameters,setParameters]=useState<unknown>(initial);
  useTaskObservation({parameters:map?{...initial,...map}:parameters,
    status:archived?"archived":run?"previous run available":"ready",
    result:run&&{parameters:run.session.config,metrics:experimentEvidence(run.results),hypothesis:run.hypothesis}});
  if ("walls" in initial && map && !archived) {
    const valid=pathfindingEngine.validate({...initial,...map});
    return <div className="lab-console"><aside className="creator-parameters"><h2>地图参数</h2>
      <form action={action}><input type="hidden" name="engineId" value={engineId}/><input type="hidden" name="runId" value={runId}/>
        {sessionId && <><input type="hidden" name="sessionId" value={sessionId}/><input type="hidden" name="revision" value={revision}/></>}
        <input type="hidden" name="seed" value={initial.seed}/><input type="hidden" name="parameters" value={JSON.stringify({goalLabel:initial.goalLabel,map:{kind:"custom",...map}})}/>
        <p>障碍 {map.walls.length} 格</p>{!valid && <p role="status">起终点之间需要通路。</p>}
        <fieldset disabled={!valid}><RunControl prediction={run?.hypothesis}/></fieldset></form></aside>
      <div><h2>编辑地图</h2><PathfindingMapEditor map={map} onChange={setMap}/>
      {run && "dijkstra" in run.results && <SavedPathfindingReplay map={initial} results={run.results} studio/>}</div></div>;
  }
  if (archived && "walls" in initial && run && "dijkstra" in run.results) return <SavedPathfindingReplay map={initial} results={run.results} studio/>;
  if ("walls" in initial || engineId==="pathfinding") return null;
  if (archived) return <><p>此实验已归档。</p><SimulationResultReplay engineId={engineId} config={initial} results={run?.results}/></>;
  return <SimulationWorkbench engineId={engineId} initial={initial} results={run?.results} action={action}
    sessionId={sessionId} revision={revision} nextRunId={runId} onParameters={setParameters} onEdited={()=>{}} notebook
    runButton={()=> <RunControl prediction={run?.hypothesis}/>}/>;
}
