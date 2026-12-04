import { studioTasks } from "./labTasks/index";
import { nativeCaseLibrary } from "./experiments/nativeCaseLibrary";
export const nativeCaseIds = new Set(nativeCaseLibrary.map(lab => lab.id));
export const caseCatalog = [...studioTasks.filter(lab => !nativeCaseIds.has(lab.id)), ...nativeCaseLibrary];
export const nativeSpaces: Readonly<Record<string, string>> = {
  pathfinding: "structures",
  sorting: "structures",
  "cpu-scheduling": "systems",
  "network-transmission": "networks",
  "memory-visualization": "programming",
  "b-plus-tree": "database",
  "knn-classification": "learning",
  "page-replacement": "systems",
  "hash-collisions": "structures",
  "k-means": "learning",
  "gradient-descent": "learning",
  "tree-traversal": "structures",
  "graph-traversal": "structures",
  "deadlock-avoidance": "systems",
  "tcp-congestion": "networks",
  "dynamic-routing": "networks",
  "memory-allocation": "systems",
  "transaction-concurrency": "database",
  ...Object.fromEntries(nativeCaseLibrary.map(({ id, space }) => [id, space])),
};
export const withheldLabReasons = {
  "variable-scope": "旧回放只显示输入值。",
  "context-exit": "旧回放未追踪资源状态。",
};
export const successors: Readonly<Record<string, string>> = {
  "sql-grouping": "sql-group-workshop",
  "sql-null": "sql-null-workshop",
  "outer-join-filter": "sql-join-workshop",
  "git-snapshot": "git-index-worktree",
  "linear-regression": "train-fit-residual",
};
const approved = new Set([...Object.keys(nativeSpaces), ...studioTasks.map((t) => t.id)]);
export function isLabPublished(id: string): boolean {
  return approved.has(id);
}
