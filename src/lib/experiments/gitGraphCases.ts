const runtime = "Learn Git Branching";
const diverge = "git checkout -b topic;git commit;git checkout main;git commit";
function scenario(lesson: string, setup: string) {
  return "git/index.html?NODEMO&locale=zh_CN&lesson=" + lesson + "&command=" + encodeURIComponent(setup);
}
export const gitGraphCases = [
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
