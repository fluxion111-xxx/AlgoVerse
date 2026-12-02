import { parseGitActions } from "../labTasks/gitInput";
import git from "isomorphic-git";
import { Volume, createFsFromVolume } from "memfs";
import type { RuntimeTrial } from "../runtimeTrial";
export async function runGit(source: string) {
  const ops = parseGitActions(source);
  const fs = createFsFromVolume(new Volume());
  const dir = "/repo",
    filepath = "notes.txt",
    ctx = { fs, dir },
    path = dir + "/" + filepath;
  fs.mkdirSync(dir);
  await git.init({ ...ctx, defaultBranch: "main" });
  let seq = 0;
  const commit = (message: string) =>
    git.commit({
      ...ctx,
      message,
      author: { name: "Lab", email: "lab@localhost", timestamp: 1700000000 + seq++, timezoneOffset: 0 },
    });
  fs.writeFileSync(path, "初始笔记");
  await git.add({ ...ctx, filepath });
  await commit("初始提交");
  const rows: string[][] = [];
  async function inspect(op: string) {
    const oid = await git.resolveRef({ ...ctx, ref: "HEAD" });
    const head = new TextDecoder().decode((await git.readBlob({ ...ctx, oid, filepath })).blob);
    let index = "";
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
    rows.push([op, branch, fs.readFileSync(path, "utf8").toString(), index, head, oid.slice(0, 8)]);
  }
  await inspect("初始");
  for (const item of ops) {
    const [op, arg] = item;
    switch (op) {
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
    columns: ["操作", "分支", "工作树", "暂存区", "HEAD 内容", "提交"],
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
