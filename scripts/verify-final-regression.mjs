import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import {resolve} from "node:path";

const [group,...options]=process.argv.slice(2);
const retry=options.includes("--retry"),filter=options.filter(s=>!s.startsWith("--"));
assert.ok(["original","second"].includes(group));
const prior=await readFile(group==="original"?"docs/实验引擎复用逐课审计.md":"docs/第二轮进阶课例验收.md","utf8");
const batches=new Map();
const second={programming:"check-second-programs",circuits:"check-circuit-expansion",database:"check-second-sql",learning:"check-second-training",graphics:"check-second-graphics",git:"check-reused-workspaces",events:"check-second-raft",compiler:"check-second-parser",structures:"check-second-structures",systems:"check-second-systems",networks:"check-second-networks"};
for(const line of prior.split(/\r?\n/)){
 const match=line.match(/^\| \[.*?\]\(http:\/\/localhost:3000\/experiments\/room\/([^/]+)\/([a-z0-9-]+)\)/);
 if(!match) continue;
 const [,room,id]=match;
 const suite=group==="original"?(line.match(/\.\.\/scripts\/([\w-]+)\.mjs/)?.[1] ?? (room==="learning"?"check-training-reuse":null)):room==="systems"&&!id.startsWith("cpu-")?"check-second-memory":second[room];
 assert.ok(suite,id);if(!batches.has(suite))batches.set(suite,[]);batches.get(suite).push(id);
}
assert.equal([...batches.values()].flat().length,group==="original"?317:165);
const folder=resolve(".algoverse-dev/final-course-audit","regression-"+group);await mkdir(folder,{recursive:true});
let errors=0;
for(const [suite,ids] of batches){
 if(filter.length&&!filter.includes(suite))continue;
 const file=resolve(folder,suite+".json");
 let previous;
 if(retry){try{previous=JSON.parse(await readFile(file,"utf8"));}catch(error){if(error.code!=="ENOENT")throw error;}if(previous?.code===0)continue;}
 const supportsIds=group==="second" || ["check-course-migration","check-reused-workspaces","check-program-curriculum","check-program-lessons","check-network-expansion","check-structure-expansion","check-circuit-expansion","check-graphics-catalog","check-database-expansion","check-training-reuse","check-focused-experiments"].includes(suite);
 const args=supportsIds?ids.filter(id=>!previous?.explicit.includes(id)):[];
 if(supportsIds&&!args.length){
   const failedLines=(previous?.stderr??"").split(/\r?\n/).filter(s=>s.startsWith("FAIL "));
   const failedIds=ids.filter(id=>failedLines.some(s=>s.split(/\s+/).includes(id)));
   args.push(...(failedIds.length?failedIds:ids));
 }
 const child=spawn(process.execPath,["scripts/"+suite+".mjs",...args],{windowsHide:true,stdio:["ignore","pipe","pipe"]});
 let out="",err="";child.stdout.on("data",s=>out+=s);child.stderr.on("data",s=>err+=s);
 const code=await new Promise((ok,fail)=>{child.on("error",fail);child.on("close",ok);});
 const matches=ids.filter(id=>previous?.explicit.includes(id) || out.split(/\r?\n/).some(s=>s.startsWith("PASS ")&&s.split(/[\s,:：·]+/).includes(id)));
 const result={suite,code,assigned:ids.length,explicit:matches,stdout:out,stderr:err};
 await writeFile(file,JSON.stringify(result,null,2)+"\n");
 if(code!==0){errors++;console.error("FAIL",suite,err.split(/\r?\n/).filter(s=>s.includes("FAIL")).slice(0,5).join(" "));}
 else console.log("PASS",suite,ids.length,"catalog entries mapped to this suite,",matches.length,"explicit per-course markers");
}process.exitCode=errors?1:0;
