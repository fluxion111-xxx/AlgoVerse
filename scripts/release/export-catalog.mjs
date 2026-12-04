// Export published, redistributable teaching material only. No other database/schema is read.
import {execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync,readFileSync,readdirSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../../",import.meta.url)), dir=resolve(root,"integration/release/catalog");
mkdirSync(resolve(dir,"licenses"),{recursive:true});
const sources=JSON.parse(readFileSync(resolve(root,"integration/resources/sources.json")));
const publicIds=Object.entries(sources).filter(([,s])=>!s.license.includes("-NC")&&!s.license.includes("-ND")).map(([id])=>id);
const ids=publicIds.map(s=>"'"+s+"'").join(",");
const released="(select source_id,revision from resources.publications where source_id in ("+ids+"))";
const eligible="(source_id,revision) in "+released;
const chapter=eligible+" and not (source_id='se-edu-software-engineering' and path like 'cppToJava/%')";
const tables=[
 ["sources","id,repository,kind","true"],["subjects","id,title","true"],
 ["versions","source_id,revision,content_hash,metadata,imported_at",eligible],
 ["publications","source_id,revision,published_at",eligible],["version_subjects","source_id,revision,subject_id",eligible],
 ["chapters","source_id,revision,path,position,title,body,sha256,headings,images,structure",chapter],
 ["files","source_id,revision,path,kind,media_type,license,sha256,content",chapter+" and license not like '%-NC%' and license not like '%-ND%'"],
 ["chapter_presentations","source_id,revision,path,body,processor",chapter],
 ["chinese_editions","source_id,revision,title",eligible],["chinese_chapters","source_id,revision,path,title,body,structure,heading_ids,original_sha256,processor,prose_units",chapter],
 ["courses","id,title,position,engines","true"],["course_sources","course_id,source_id,position","true"],["source_aliases","previous,source_id","true"]
];
const parts=[];
for(const [name,cols,where] of tables){
 const order=cols.split(",").slice(0,["files","chapters","chinese_chapters","chapter_presentations","version_subjects"].includes(name)?3:1).join(",");
 const data=execFileSync("docker",["exec","algoverse-resources-postgres-1","psql","-X","-v","ON_ERROR_STOP=1","-U","algoverse_resources_admin","-d","algoverse_resources","-c","COPY (SELECT "+cols+" FROM resources."+name+" WHERE "+where+" ORDER BY "+order+") TO STDOUT"],{maxBuffer:350*1024*1024});
 parts.push(Buffer.from("COPY resources."+name+" ("+cols+") FROM stdin;\n"),data,Buffer.from("\\.\n"));
}
const caches=readdirSync(resolve(root,".algoverse-dev")).filter(n=>n.startsWith("resource-source")).map(d=>resolve(root,".algoverse-dev",d));
const attribution=[];
for(const id of publicIds){
 const s=sources[id]; let repository;
 for(const d of caches){try{execFileSync("git",["-C",d,"cat-file","-e",s.revision+"^{commit}"],{stdio:"ignore",env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});repository=d;break;}catch{}}
 if(!repository)throw Error("Missing pinned source "+id);
 const evidence=[s.licenseFile??"LICENSE",...(s.licenseEvidence??[]).map(e=>e.path)];
 for(const [i,file] of evidence.entries()){
  const bytes=execFileSync("git",["-C",repository,"show",s.revision+":"+file],{maxBuffer:4*1024*1024});
  const digest=createHash("sha256").update(bytes).digest("hex");
  if(digest!==(i===0?s.licenseSha256:s.licenseEvidence[i-1].sha256))throw Error("License mismatch "+id);
  writeFileSync(resolve(dir,"licenses",id+"-"+i+".txt"),bytes);
 }
 attribution.push({id,title:s.title,authors:s.credits,source:s.repository,revision:s.revision,license:s.license,licenseUrl:s.licenseUrl,codeLicense:s.codeLicense,edition:s.editionUrl,linkOnly:!!s.linkOnly});
}
const pack=gzipSync(Buffer.concat(parts),{level:8});
writeFileSync(resolve(dir,"published.sql.gz"),pack);
writeFileSync(resolve(dir,"sources.json"),JSON.stringify({sha256:createHash("sha256").update(pack).digest("hex"),resources:attribution},null,2)+"\n");
console.log(publicIds.length+" approved publications, "+pack.length+" bytes");
