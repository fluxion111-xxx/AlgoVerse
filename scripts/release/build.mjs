import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "../dev-stack.mjs";
import { pathToFileURL } from "node:url";

const stamp = join(root, ".next-release", "algoverse-source.sha256");

function sourceStamp() {
  const hash = createHash("sha256");
  function visit(path) {
    const location = join(root, path);
    const stat = statSync(location);
    if (stat.isDirectory()) {
      for (const name of readdirSync(location).sort()) {
        if (!name.startsWith(".") && name !== "node_modules") visit(path + "/" + name);
      }
    } else {
      hash.update(JSON.stringify([path, stat.size]));
      hash.update(readFileSync(location));
    }
  }
  for (const path of ["package.json","package-lock.json","next.config.ts","tsconfig.json","postcss.config.mjs",
    "src","public","prototype-v2/dist","integration/resources","integration/arlo/shell/typography.css"]) visit(path);
  return hash.digest("hex");
}

export function currentBuild() {
  return existsSync(join(root,".next-release","BUILD_ID")) &&
    existsSync(stamp) && readFileSync(stamp,"utf8") === sourceStamp();
}

export function build() {
  const before = sourceStamp();
  const result = spawnSync(process.execPath,[join(root,"node_modules/next/dist/bin/next"),"build","--webpack"],{
    cwd:root, windowsHide:true, stdio:"inherit",env:{...process.env,NEXT_TELEMETRY_DISABLED:"1"},
  });
  if(result.error || result.status!==0) throw Error("生产构建失败。");
  if(sourceStamp()!==before) throw Error("构建期间源码有更新，请重新启动。");
  writeFileSync(stamp,before);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try { build(); } catch(error){console.error(error.message);process.exitCode=1;}
}
