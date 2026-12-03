import type { NativeCase } from "./nativeCaseLibrary";

const runtime = "Learn Git Branching";
const diverge = "git checkout -b topic;git commit;git checkout main;git commit";
function scenario(lesson: string, setup: string) {
  return "git/index.html?NODEMO&locale=zh_CN&lesson=" + lesson + "&command=" + encodeURIComponent(setup);
}
export const gitGraphCases = [
  { id:"git-two-parent-selectors",space:"git",title:"沿合并提交的两个父引用",english:"Select the parents of a merge",
    description:"从同一合并提交创建两个分支，分别指向第一和第二父提交。",englishDescription:"Start from one merge and point two branches at its first and second parent.",
    runtime,path:scenario("parents",diverge+";git merge topic"),topicIds:["git-commit-parent-tree"],level:"进阶",
    reference:"/professional/git/SOURCE.txt",
    steps:["记录合并后的 main。","分别创建指向两个父节点的分支。","沿提交边核对每个父节点属于哪条原始历史。"],
    stepsEn:["Record the merge on main.","Create a branch for each parent.","Trace the edges to identify where each parent came from."] },
  { id:"git-reset-saved-ref",space:"git",title:"移动分支与保留恢复引用",english:"Reset a branch while keeping a rescue ref",
    description:"保存当前提交的引用，再在模拟仓库移动 main。用保存的分支恢复原历史。",englishDescription:"Save the current tip, move main in the simulation, and recover it using the saved branch.",
    runtime,path:scenario("reset","git commit;git commit"),topicIds:["git-commit-parent-tree","git-revert-public-commit"],level:"高级",
    reference:"/professional/git/SOURCE.txt",
    steps:["创建 rescue，再移动 main。","沿图确认 rescue 仍指向原提交。","使用 rescue 恢复 main，比较图中新增提交数。"],
    stepsEn:["Create rescue, then move main.","Confirm rescue still points to the old tip.","Restore main via rescue and count added commits."] },
  { id:"git-fetch-tracking-ref", space:"git", title:"获取远端与跟踪引用", english:"Fetch and remote-tracking references",
    description:"使用站内模拟远端，观察 fetch 更新跟踪引用时，本地分支指向哪里。", englishDescription:"Advance the simulated remote, fetch, and compare the local branch with its remote-tracking reference.",
    runtime, path:scenario("fetch","git fakeCreateRemote"), topicIds:["git-fetch-remote-tracking"],
    steps:["模拟远端提交，记下本地 main。","获取远端引用。","检查 o/main 的移动和 main 的位置。"],
    stepsEn:["Simulate a remote commit and record local main.","Fetch the remote references.","Compare o/main with the local main branch."] },
  { id:"git-push-divergence", space:"git", title:"非快进推送与安全整合", english:"Diverged branches and push rejection",
    description:"对本地和站内模拟远端分别提交，观察推送拒绝，再整合变更并重试。", englishDescription:"Diverge from the simulated remote, inspect the rejected push, then integrate and retry.",
    runtime, path:scenario("rejected","git fakeCreateRemote;git commit;git fakeTeamwork"), topicIds:["git-push-non-fast-forward"],
    steps:["尝试推送，观察拒绝信息。","拉取并变基，找到新的共同历史。","再次推送，检查两端引用。"],
    stepsEn:["Attempt to push and inspect the rejection.","Pull with rebase and inspect the new common history.","Push again and verify both references."] },
  { id:"git-merge-parentage", space:"git", title:"分叉历史与双亲合并", english:"Diverged history and merge parents",
    description:"两条分支各有一个独立提交。合并后，沿两条父边找回各自的历史。",
    englishDescription:"Merge two diverged branches and trace both parents of the resulting commit.",
    runtime, path:scenario("merge",diverge), topicIds:["git-commit-parent-tree","git-merge-rebase"],
    steps:["确认 main 和 topic 已经分叉。","点击合并 topic。","沿新提交的两条边回看两个父提交。"],
    stepsEn:["Locate the diverged main and topic branches.","Choose Merge topic.","Follow both parents of the new commit."] },
  { id:"git-rebase-ancestry", space:"git", title:"变基与提交身份", english:"Rebase and commit identity",
    description:"将分支上的修改重放到新起点，观察父提交和提交编号怎样改变。",
    englishDescription:"Replay topic on a new base. Compare the parent and identity of the replayed commit.",
    runtime, path:scenario("rebase",diverge + ";git checkout topic"), topicIds:["git-merge-rebase"],
    steps:["记下 topic 当前提交。","点击变基到 main。","比较原提交与新提交的父节点。"],
    stepsEn:["Record the current topic commit.","Choose Rebase onto main.","Compare the parents of the original and replayed commits."] },
  { id:"git-revert-public-history", space:"git", title:"用反向提交撤销公开修改", english:"Undo a change with a revert commit",
    description:"观察 revert 如何添加一个反向提交，并保留原提交与历史。",
    englishDescription:"Observe how revert adds a reversing commit while retaining the original history.",
    runtime, path:scenario("revert","git commit"), topicIds:["git-revert-public-commit"],
    steps:["记下 main 当前指向。","点击撤销当前提交。","检查分支增加的节点及其父节点。"],
    stepsEn:["Record the tip of main.","Choose Revert current commit.","Inspect the new commit and its parent."] },
] as const;

const upstreamLevels = {
  tags: "mixed4", describe: "mixed5", interactiveRebase: "move2", selectiveRebase: "advanced3",
  manyRebases: "advanced1", staging: "move3", fetchArgs: "remoteAdvanced6",
  pullArgs: "remoteAdvanced8", pushArgs2: "remoteAdvanced5", pushManyFeatures: "remoteAdvanced1",
} as const;

export const gitReuseCases: NativeCase[] = ([
  ["tags","发布标签与游离检出","Release tags and detached checkout","git-commit-parent-tree","标记两个发布点。检出 v1 后，再画出 HEAD 的位置。","Tag the two release commits, check out v1 and inspect where HEAD points."],
  ["describe","离发布标签还有几次提交","Describe distance from a release","git-commit-parent-tree","对两条引用运行 describe。对照最近标签和距离。","Describe two refs. Compare their nearest tags and distances."],
  ["interactiveRebase","交互式重排提交","Reordering commits interactively","git-merge-rebase","打开重排面板。互换中间两项，再核对父边。","Open the interactive rebase panel and swap two commits. Inspect the new parents."],
  ["selectiveRebase","按给定次序重放多个提交","Replaying different subsets on two branches","git-merge-rebase","给两条分支挑不同提交。按目标图核对顺序。","Rebuild two branches from different subsets. Compare ordering with the goal tree."],
  ["manyRebases","多分支串联变基","Chaining several branch rebases","git-merge-rebase","依次叠放四条分支。核对每个基点。","Stack four branches in order. Check every updated base, including main."],
  ["staging","分两次暂存和提交","Separate changes into two commits","git-commit-parent-tree","先暂存脚本，再提交样式。核对两组文件。","Stage and commit the script first, then the stylesheet. Inspect each commit's files."],
  ["fetchArgs","抓取到指定本地引用","Fetching into specified local refs","git-fetch-remote-tracking","把两个远端提交抓到不同引用。核对本地图。","Fetch two remote commits into named local refs and inspect the destinations."],
  ["pullArgs","拉取同时指定来源和目标","Pull with explicit source and destination","git-fetch-remote-tracking","跟踪两条拉取命令。区分引用更新和当前分支合并。","Run two explicit pull refspecs. Distinguish ref updates from the merge into HEAD."],
  ["pushArgs2","用不同名推送到远端","Pushing to differently named remote refs","git-push-non-fast-forward","推送时指定来源和远端名。核对远端指针。","Specify a source and a differently named destination. Inspect remote refs."],
  ["pushManyFeatures","共享主干上的多功能推送","Publishing multiple features to a shared main","git-push-non-fast-forward","对齐团队更新，再依次发布功能。检查两张提交图。","Integrate teammates' updates before publishing multiple features. Verify both trees."],
] as const).map(([levelId, title, english, topic, task, taskEn]) => ({
  id: "git-level-" + levelId.replace(/[A-Z]/g, letter => "-" + letter.toLowerCase()),
  space: "git", runtime, level: "高级", title, english, description: task, englishDescription: taskEn,
  topicIds: [topic], path: "git/index.html?NODEMO&locale=zh_CN&level=" + upstreamLevels[levelId],
  steps: [task, "用目标图核对结果。"], stepsEn: [taskEn, "Compare your result with the built-in goal graph."],
  reference: "/professional/git/SOURCE.txt",
}));
