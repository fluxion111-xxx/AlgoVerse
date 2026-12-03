import { parseGitActions } from "../labTasks/gitInput";
import git from "isomorphic-git";
import { Volume, createFsFromVolume } from "memfs";
import type { RuntimeTrial } from "../runtimeTrial";
import {gitInvestigations} from "../experiments/finalGit";
export async function runGit(source: string,lesson?:string,variant=0) {
  const edits=parseGitActions(source);
  const course=gitInvestigations.find(c=>c.id===lesson);
  if(lesson&&(!course||![0,1].includes(variant)))throw Error("Invalid course selection");
  const ops=course?[...course.prefix,...course.variants[variant],...edits]:edits;
  const fs = createFsFromVolume(new Volume());
  const dir = "/repo",
    filepath = "notes.txt",
    ctx = { fs, dir },
    path = dir + "/" + filepath;
  fs.mkdirSync(dir);
  await git.init({ ...ctx, defaultBranch: "main" });
  let seq = 0;
  const author=()=>({name:"Lab",email:"lab@localhost",timestamp:1700000000+seq++,timezoneOffset:0});
  let note="";
  const commit = (message: string) =>
    git.commit({
      ...ctx,
      message,
      author: author(),
    });
  fs.writeFileSync(path, "初始笔记");
  await git.add({ ...ctx, filepath });
  await commit("初始提交");
  const rows: string[][] = [];
  async function inspect(op: string) {
    const oid = await git.resolveRef({ ...ctx, ref: "HEAD" });
    const tracked=!course || (await git.listFiles({...ctx,ref:oid})).includes(filepath);
    const head=tracked?new TextDecoder().decode((await git.readBlob({...ctx,oid,filepath})).blob):"∅";
    let index: string | undefined;
    await git.walk({
      ...ctx,
      trees: [git.STAGE()],
      map: async (p, entries) => {
        if (p === filepath) {
          const id = await entries[0]?.oid();
          if (id) index = new TextDecoder().decode((await git.readBlob({ ...ctx, oid: id })).blob);
        }
      },
    });
    const branch = (await git.currentBranch(ctx)) ?? "HEAD";
    const row=[op, branch, fs.existsSync(path)?fs.readFileSync(path,"utf8").toString():"∅",index??(course?"∅":""),head,oid.slice(0,8)];
    if(course)row.push(note);
    rows.push(row);
  }
  await inspect("初始");
  for (const item of ops) {
    const [op, arg] = item;
    note="";
    switch (op) {
      case "combine": {
        const theirs=arg==="main"?"main":"side";
        try {
          const merged=await git.merge({...ctx,theirs,author:author(),fastForwardOnly:arg==="ff",abortOnConflict:arg!=="markers"});
          note="merged "+(merged.oid??"fast-forward").slice(0,8);
          await git.checkout({...ctx,ref:(await git.currentBranch(ctx))!,force:true});
        } catch(error){
          if(!(error instanceof Error)||!["MergeConflictError","FastForwardError"].includes(error.name))throw error;
          note=error.name;
        }
        break;
      }
      case "resolve":{
        const parents=await Promise.all(["HEAD","side"].map(ref=>git.resolveRef({...ctx,ref})));
        await git.commit({...ctx,author:author(),message:"resolved",parent:parents});note="parents "+parents.map(p=>p.slice(0,8)).join(" ");break;
      }
      case "pick":{
        const oid=await git.resolveRef({...ctx,ref:arg});await git.cherryPick({...ctx,oid,committer:author()});
        await git.checkout({...ctx,ref:"main",force:true});break;
      }
      case "ancestor":{const [oid,ancestor]=await Promise.all(["HEAD",arg].map(ref=>git.resolveRef({...ctx,ref})));note="reachable "+await git.isDescendent({...ctx,oid,ancestor});break;}
      case "amend":await git.commit({...ctx,author:author(),message:arg,amend:true});break;
      case "tag":if(arg==="light")await git.tag({...ctx,ref:"release"});else await git.annotatedTag({...ctx,ref:"release",message:"release note",tagger:author()});break;
      case "inspect-tag":{
        const oid=await git.resolveRef({...ctx,ref:"refs/tags/release"});const raw=await git.readObject({...ctx,oid});
        const peeled=raw.type==="tag"?(await git.readTag({...ctx,oid})).tag.object:oid;note=raw.type+" → commit "+peeled.slice(0,8);break;
      }
      case "compare-blob":{
        const old=await git.readBlob({...ctx,oid:await git.resolveRef({...ctx,ref:"HEAD"}),filepath});
        const live=await git.hashBlob({object:new Uint8Array(fs.readFileSync(path) as Buffer)});
        note="same blob "+(old.oid===live.oid);break;
      }
      case "extra":fs.writeFileSync(dir+"/copy.txt",arg);break;
      case "stage-extra":await git.add({...ctx,filepath:"copy.txt"});break;
      case "compare-tree":{const c=(await git.readCommit({...ctx,oid:await git.resolveRef({...ctx,ref:"HEAD"})})).commit;const parent=(await git.readCommit({...ctx,oid:c.parent[0]})).commit;note="same tree "+(c.tree===parent.tree);break;}
      case "dated":{const oid=await git.commit({...ctx,author:{...author(),timestamp:arg==="early"?1700000030:1700000060},message:"metadata"});note="commit "+oid.slice(0,8)+" · tree "+(await git.readCommit({...ctx,oid})).commit.tree.slice(0,8);break;}
      case "first-parent":{const c=(await git.readCommit({...ctx,oid:await git.resolveRef({...ctx,ref:"HEAD"})})).commit;note=(await git.readCommit({...ctx,oid:c.parent[0]})).commit.message.trim();break;}
      case "base":{const oids=await Promise.all(["main",arg].map(ref=>git.resolveRef({...ctx,ref})));const [oid]=await git.findMergeBase({...ctx,oids});note=(await git.readCommit({...ctx,oid})).commit.message.trim();break;}
      case "try-checkout":try{await git.checkout({...ctx,ref:"side",force:arg==="force"});note="checked out";}catch(error){if(!(error instanceof Error)||error.name!=="CheckoutConflictError")throw error;note=error.name;}break;
      case "untrack":await git.remove({...ctx,filepath});break;
      case "erase":fs.unlinkSync(path);break;
      case "recover":
      case "read-version":{const oid=await git.resolveRef({...ctx,ref:arg});const {blob}=await git.readBlob({...ctx,oid,filepath});if(op==="recover")fs.writeFileSync(path,Buffer.from(blob));else note=new TextDecoder().decode(blob);break;}
      case "drop-side":{const tip=await git.resolveRef({...ctx,ref:"side"});await git.deleteBranch({...ctx,ref:"side"});const oid=await git.resolveRef({...ctx,ref:"main"});note="reachable "+(oid===tip||await git.isDescendent({...ctx,oid,ancestor:tip}));break;}
      case "add":
        await git.add({ ...ctx, filepath });
        break;
      case "write":
        fs.writeFileSync(path, arg);
        break;
      case "commit":
        await commit(arg);
        break;
      case "branch":
        await git.branch({ ...ctx, ref: arg });
        break;
      case "checkout":
        await git.checkout({ ...ctx, ref: arg });
        break;
      case "merge":
        await git.merge({ ...ctx, theirs: arg, fastForwardOnly: true });
        break;
    }
    await inspect(op + (op === "branch" || op === "checkout" || op === "merge" ? " " + arg : ""));
  }
  const branches = await Promise.all(
    (await git.listBranches(ctx)).map(async (name) => ({
      name,
      oid: (await git.resolveRef({ ...ctx, ref: name })).slice(0, 8),
    })),
  );
  const log = await git.log(ctx);
  const trial: RuntimeTrial = {
    runtimeVersion: "isomorphic-git 1.44.20",
    parameters: { source },
    metrics: { 当前提交数: log.length, 本地分支: branches.length, 操作步数: ops.length },
    columns: ["操作", "分支", "工作树", "暂存区", "HEAD 内容", "提交",...(course?["读数"]:[])],
    steps: rows,
  };
  return {
    trial,
    branches,
    log: log.map((e) => ({
      oid: e.oid.slice(0, 8),
      parent: e.commit.parent.map((x) => x.slice(0, 8)),
      message: e.commit.message.trim(),
    })),
  };
}
