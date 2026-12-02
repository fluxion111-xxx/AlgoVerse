import type { StudioTask } from "./types";

export const gitTasks: StudioTask[] = [
  {
    id: "git-index-worktree",
    space: "git",
    runtime: "isomorphic-git",
    title: "暂存区与工作树",
    description: "编辑同一文件两次，只提交暂存的版本。",
    topicIds: ["git-staging", "git-commit-parent-tree"],
    goal: "核对同一文件的三个版本。",
    starter: '[["write","版本一"],["add"],["write","版本二"]]',
    steps: [
      "运行初始操作，查看三份文件。",
      "提交暂存的版本，再检查 HEAD。",
      "重新暂存并提交，比较两次树对象。",
    ],
    challenge: "工作树保留第二版时，怎样让提交只包含第一版？",
  },
  {
    id: "git-fast-forward",
    space: "git",
    runtime: "isomorphic-git",
    title: "快进合并与父提交",
    description: "创建分支，在独立仓库中移动引用。",
    topicIds: ["git-fast-forward-history", "git-commit-parent-tree"],
    goal: "快进会创建提交吗？",
    starter:
      '[["branch","topic"],["checkout","topic"],["write","分支改动"],["add"],["commit","更新说明"],["checkout","main"]]',
    steps: ["运行初始操作，找出两个分支的位置。", "选择快进合并 topic。", "核对提交数和主分支指向。"],
    challenge: "让两个分支各自提交，再尝试快进合并。",
  },
];
