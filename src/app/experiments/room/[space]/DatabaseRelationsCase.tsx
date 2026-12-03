"use client";

import { useEffect, useRef, useState } from "react";
import type { DatabaseRequest } from "./DatabaseExplorer";

export const relationFixtures: Record<string, "ancestry" | "foreign" | "predicate" | undefined> = {"sql-recursive-ancestry":"ancestry", "sql-foreign-key-integrity":"foreign", "sql-partial-index-predicate":"predicate"};
type PlanNode = { "Node Type": string; "Index Name"?: string; Plans?: PlanNode[] };
type Outcome = {rows: unknown[][]; plan?: string[]; sql:string};
const members = "SELECT t.id AS team, m.id AS member FROM teams t LEFT JOIN memberships m ON m.team_id=t.id ORDER BY t.id,m.id";
const ancestry = (id: number) => `WITH RECURSIVE chain(id,parent_id,depth,path) AS (SELECT id,parent_id,0,ARRAY[id] FROM members WHERE id=${id} UNION ALL SELECT m.id,m.parent_id,c.depth+1,c.path||m.id FROM members m JOIN chain c ON m.id=c.parent_id WHERE NOT m.id=ANY(c.path) AND c.depth<30) SELECT id,parent_id,depth FROM chain ORDER BY depth`;
const indexPlan = (condition: boolean) => `EXPLAIN (ANALYZE,FORMAT JSON) SELECT id FROM tickets WHERE tracking=400${condition ? " AND status='open'" : ""}`;
function exclusion(missing: boolean, exists: boolean) {
  const keys = missing ? "(1),(NULL::integer)" : "(1)";
  const test = exists ? "NOT EXISTS (SELECT 1 FROM removed WHERE removed.id=c.id)" : "c.id NOT IN (SELECT id FROM removed)";
  return `WITH removed(id) AS (VALUES ${keys}) SELECT c.id, ${test} AS kept FROM (VALUES (1),(2),(3)) c(id) ORDER BY c.id`;
}
const partialIndex = "CREATE INDEX open_tracking_idx ON tickets(tracking) WHERE status='open'";
const copy = {
  zh:{exclusion:"哪些值通过筛选",ancestry:"递归路径", foreign:"外键写入实验", predicate:"部分索引对照", member:"起点编号", run:"跟踪上级", addMember:"插入成员 8", addTeam:"创建团队 7", remove:"删除团队 7", make:"建部分索引", filtered:"含状态条件", plain:"省略状态条件", teams:"团队", members:"成员", noChild:"暂无成员", depth:"深度", current:"当前计划", earlier:"前次计划", refresh:"重新读取", error:"数据库返回", fact:"SQL 语句"},
  en:{exclusion:"Which candidates pass?",ancestry:"Recursive path", foreign:"Foreign key writes", predicate:"Partial index comparison", member:"Starting ID", run:"Trace parents", addMember:"Insert member 8", addTeam:"Create team 7", remove:"Delete team 7", make:"Create partial index", filtered:"With status condition", plain:"Without status condition", teams:"Team", members:"Member", noChild:"No members", depth:"Depth", current:"Current plan", earlier:"Previous plan", refresh:"Read again", error:"Database response", fact:"SQL statement"},
};
function describe(node: PlanNode): string[] {
  return [node["Node Type"] + (node["Index Name"] ? ` · ${node["Index Name"]}` : ""), ...(node.Plans ?? []).flatMap(describe)];
}
async function read(request: DatabaseRequest, sql: string, isPlan: boolean): Promise<Outcome> {
  const [result] = await request<{rows:unknown[][]}[]>("exec",sql);
  if (!isPlan) return {rows:result.rows,sql};
  const raw=result.rows[0]?.[0];
  const data=(typeof raw === "string" ? JSON.parse(raw) : raw) as {Plan:PlanNode}[];
  return {rows:result.rows,plan:describe(data[0].Plan),sql};
}
export function DatabaseRelationsCase({fixture, request, language}: {fixture:"ancestry"|"foreign"|"predicate"|"exclusion";request:DatabaseRequest;language:"en"|"zh"}) {
  const text=copy[language];
  const [start,setStart]=useState("4");
  const [working,setWorking]=useState(false);
  const [outcome,setOutcome]=useState<Outcome>();
  const [previous,setPrevious]=useState<Outcome>();
  const [issue,setIssue]=useState("");
  const initialRead = useRef<{request: DatabaseRequest; sql: string; result: Promise<Outcome>} | null>(null);
  useEffect(()=>{
    let active=true;
    const sql=fixture==="exclusion" ? exclusion(false,false) : fixture==="ancestry" ? ancestry(4) : fixture==="foreign" ? members : indexPlan(true);
    setWorking(true);
    if (initialRead.current?.request !== request || initialRead.current.sql !== sql) {
      initialRead.current = {request, sql, result:read(request,sql,fixture==="predicate")};
    }
    initialRead.current.result.then(result=>{if(active)setOutcome(result);}, error=>{if(active)setIssue(error.message);}).finally(()=>{if(active)setWorking(false);});
    return ()=>{active=false;};
  },[fixture,request]);
  async function run(sql:string, write?:string) {
    setWorking(true);setIssue("");
    try {
      if (write) await request("exec",write);
      const result=await read(request,sql,fixture==="predicate");
      setPrevious(outcome);setOutcome(result);
    } catch(error) {setIssue(error instanceof Error ? error.message : String(error));}
    finally {setWorking(false);}
  }
  return <section className="db-inquiry" aria-label={text[fixture]}><h3>{text[fixture]}</h3>
    {fixture==="exclusion" && <ol className="db-decision-path">{outcome?.rows.map(([id,kept])=><li key={String(id)} data-decision={String(kept)}>
      <code>{String(id)}</code><span aria-hidden="true"> → </span><strong>{kept===null?"NULL":String(kept).toUpperCase()}</strong>
      <small>{kept ? (language==="en"?" kept":" 保留") : (language==="en"?" excluded":" 排除")}</small></li>)}</ol>}
    <div className="db-actions">
      {fixture==="exclusion" && <>{([["NOT IN · (1)",false,false],["NOT IN · (1, NULL)",true,false],["NOT EXISTS · (1, NULL)",true,true]] as const).map(([label,missing,exists])=><button type="button" key={label} disabled={working} onClick={()=>void run(exclusion(missing,exists))}>{label}</button>)}</>}
      {fixture==="ancestry" && <><label>{text.member} <input type="number" min="1" step="1" value={start} onChange={e=>setStart(e.target.value)} /></label>
        <button type="button" disabled={working || !/^[1-9]\d{0,8}$/.test(start)} onClick={()=>void run(ancestry(Number(start)))}>{text.run}</button></>}
      {fixture==="foreign" && <>{[[text.addMember,"INSERT INTO memberships(id,team_id) VALUES(8,7)"],[text.addTeam,"INSERT INTO teams(id) VALUES(7)"],[text.remove,"DELETE FROM teams WHERE id=7"],[text.refresh,""]].map(([title,sql])=>
        <button key={title} type="button" disabled={working} onClick={()=>void run(members,sql)}>{title}</button>)}</>}
      {fixture==="predicate" && <><button type="button" disabled={working} onClick={()=>void run(indexPlan(true),partialIndex)}>{text.make}</button>
        <button type="button" disabled={working} onClick={()=>void run(indexPlan(true))}>{text.filtered}</button><button type="button" disabled={working} onClick={()=>void run(indexPlan(false))}>{text.plain}</button></>}
    </div>
    {issue && <p role="alert">{text.error} · {issue}</p>}
    {outcome && <div aria-live="polite" data-db-outcome>
      {fixture==="ancestry" && <ol className="db-inquiry-path">{outcome.rows.map(([id,,depth])=><li key={String(id)}><small>{text.depth} {String(depth)}</small><strong>#{String(id)}</strong></li>)}</ol>}
      {fixture==="foreign" && <ul className="db-inquiry-edges">{outcome.rows.map(([team,member])=><li key={String(team)+"-"+String(member)}><strong>{text.teams} #{String(team)}</strong><span>→</span>{member==null?text.noChild:`${text.members} #${member}`}</li>)}</ul>}
      {fixture==="predicate" && <>{previous && <p>{text.earlier} · {previous.plan?.join(" → ")}</p>}<p>{text.current} · <strong>{outcome.plan?.join(" → ")}</strong></p></>}
      <details><summary>{text.fact}</summary><code>{outcome.sql}</code></details>
    </div>}
  </section>;
}
