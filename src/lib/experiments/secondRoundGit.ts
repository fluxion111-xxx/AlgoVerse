import type {NativeCase} from "./nativeCaseLibrary";
const outcomes: Record<string, readonly [string, string]> = {
  "restore": ["暂存区和工作区可分别还原。","Index and working-tree changes are restored independently."],
  "jugglingCommits2": ["修订会生成新的提交标识。","Amending a replayed commit changes its identity and the rebuilt parent chain."],
  "lockedMain": ["保护主干时可发布功能分支。","A separate published branch can retain the feature while main tracks the protected tip."],
  "mergeManyFeatures": ["每次合并保留两侧父链。","Each merge keeps both parent histories reachable from the published tip."],
  "tracking": ["上游名可以不同于本地名。","The configured upstream identifies the remote branch despite a different local name."],
  "pushArgs": ["显式来源决定发布哪条线。","The source ref supplied to push selects the commits independently of checkout."],
  "sourceNothing": ["空来源可删除远端引用。","An empty push source deletes its remote destination; the level also simulates creating a local ref by fetch."],
  "relativeRefs2": ["移动引用不会增加提交。","Moving branch pointers changes reachability without creating commits."],
  "remoteBranches": ["分离提交只靠引用延续。","A commit made in detached HEAD stays reachable through HEAD until another ref is needed."],
  "multipleParents": ["第二父边通向并入的支线。","The second parent traces the integrated side branch across a merge."],
  "fakeTeamwork": ["合并提交连接两条并行历史。","A pull after both sides advance joins the two histories with a merge."],
  "reversingChanges": ["反做会追加一条逆向提交。","Reset moves the private ref. Revert appends the inverse to shared history."],
};
const intermediate = new Set(["restore", "relativeRefs2", "remoteBranches", "fakeTeamwork", "reversingChanges"]);
const levels=[
  ["restore","move4","分别撤回暂存与工作区修改","Restoring index and working tree separately","从暂存区撤回一份文件。另将工作区改动还原，再核对提交内容。","Unstage one file, discard an unrelated working-tree edit, and verify the resulting commit."],
  ["jugglingCommits2","mixed3","挑回旧提交后定点修订","Surgical amendment by replay","重建第一项修改，只修订它，再重放后续提交。检查新旧父链。","Rebuild and amend the earlier change, then cherry-pick its successor; compare parents."],
  ["lockedMain","remote8","受保护主干的功能分支发布","Publishing when main is locked","本地对齐远端主干。另建功能分支发布，核对两端指针。","Realign local main, publish the feature separately, and inspect both remote refs."],
  ["mergeManyFeatures","remoteAdvanced2","保留三条功能分支的合并历史","Publishing three independent merge histories","合并三条开发线并发布。逐个检查合并节点的第二父边。","Integrate three features without linearizing them and inspect every second parent."],
  ["tracking","remoteAdvanced3","不同名分支的上游跟踪","Upstream identity of a differently named branch","从 o/main 建 side。拉取并推送，检查上游名如何决定目标。","Create side from o/main; pull and push to see which upstream changes."],
  ["pushArgs","remoteAdvanced4","从非当前分支发布两条引用","Pushing refs independently of checkout","不切换工作分支，分别发布 main 和 foo。观察哪条远端指针移动。","Push two named local branches and inspect remote refs without changing checkout."],
  ["sourceNothing","remoteAdvanced7","空来源引用的创建与删除","Empty-source refspecs in fetch and push","用空来源删除模拟远端引用，再在本地抓出新引用。","Push an empty source to delete a simulated remote ref, then fetch an empty source locally."],
  ["relativeRefs2","rampup3","重定多个引用与分离检出","Relocating independent refs under detached HEAD","移动两个分支并分离 HEAD。核对指针都变动而提交图不增长。","Reposition two branches and detach HEAD without creating any new commits."],
  ["remoteBranches","remote2","在远端跟踪点上分离提交","Detached work on a remote-tracking tip","分别在本地分支和跟踪点提交。观察游离提交的可达性。","Commit locally and from detached o/main. Inspect reachability from named refs."],
  ["multipleParents","advanced2","在嵌套合并中寻回支线基点","Navigating nested merge ancestry","沿主线退一层，换第二父边，再退一层。核对保存的修复基点。","Compose first- and second-parent selectors across nested merges to anchor the repair branch."],
  ["fakeTeamwork","remote5","本地和远端独立推进后拉取","Concurrent local and simulated teammate work","制造两条站内远端提交。再本地提交并拉取。查找两条汇合边。","Advance simulated teammates twice, commit locally, then pull and inspect both merge parents."],
  ["reversingChanges","rampup4","私有撤回与公开反做的历史差异","Undo on private and shared histories","在私线回退引用，在共享线追加反做。比较提交数和父节点。","Reset the private branch and revert the shared change; compare object count and ancestry."],
] as const;
export const secondGit:NativeCase[]=levels.map(([name,level,title,english,description,englishDescription])=>({
 id:"git-level-"+name.replace(/[A-Z]/g,c=>"-"+c.toLowerCase()),space:"git",title,english,level:intermediate.has(name)?"进阶":"高级",description,englishDescription,runtime:"Learn Git Branching",topicIds:["git-commit-parent-tree"],
 path:"git/index.html?NODEMO&locale=zh_CN&level="+level,steps:[description,"对照目标图核对引用。",outcomes[name][0]],stepsEn:[englishDescription,"Check both refs against the native goal graph.",outcomes[name][1]],reference:"/professional/git/SOURCE.txt",
}));
