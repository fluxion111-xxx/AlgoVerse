import {spawn} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {createInterface} from "node:readline";
import {resolve} from "node:path";
const [suite,...ids]=process.argv.slice(2);
if(!/^(check-[a-z-]+|verify-(final|capstone)-[a-z-]+)$/.test(suite))throw Error("Unknown test suite");
const directory=resolve(".algoverse-dev","final-course-audit");
await mkdir(directory,{recursive:true});
const scope=process.env.AV_AUDIT_SHARD || "";
if(!/^[a-z0-9-]*$/.test(scope))throw Error("Invalid audit shard");
const file=resolve(directory,suite+(scope?"-"+scope:"")+".json");
let measured={};
if(ids.length){try{measured=JSON.parse(await readFile(file,"utf8"));}catch(e){if(e.code!=="ENOENT")throw e;}}
for(const id of ids)delete measured[id];
const child=spawn(process.execPath,["scripts/"+suite+".mjs",...ids],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
const finished=new Promise((ok,fail)=>{child.on("error",fail);child.on("close",ok);});
for await(const line of createInterface({input:child.stdout})){
 console.log(line);
 const match=/^PASS (\S+)\s*(.*)$/.exec(line);
 if(match)measured[match[1]]=match[2]||"通过";
}
const code=await finished;
await writeFile(file,JSON.stringify(measured,null,2)+"\n");
process.exitCode=code??1;
