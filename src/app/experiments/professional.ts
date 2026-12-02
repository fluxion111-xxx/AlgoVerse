export const environments: Record<
  string,
  { name: string; path?: string; topic?: string; defaultTask?: string }
> = {
  programming: {
    name: "JupyterLite · Python",
    path: "notebook-lab/lab/index.html?path=recursion.ipynb",
    defaultTask: "code-recursive-stack",
    topic: "loop-invariants",
  },
  circuits: {
    name: "CircuitVerse",
    path: "circuits/index.html",
    topic: "multiplexer-select-line",
  },
  database: { name: "PostgreSQL · PGlite REPL", topic: "query-plans" },
  learning: {
    name: "TensorFlow Playground",
    path: "training-lab/index.html",
    topic: "nonlinear-activation",
    defaultTask: "train-xor-activation",
  },
  graphics: {
    name: "WebGL2 Fundamentals · 3D Camera",
    path: "camera-lab/index.html",
    topic: "orthographic-versus-perspective",
  },
  git: {
    name: "Learn Git Branching",
    path: "git/index.html?NODEMO&locale=zh_CN",
    topic: "git-fast-forward-history",
  },
  events: {
    name: "RaftScope",
    path: "events/index.html",
    topic: "raft-election-term",
  },
  compiler: {
    name: "OpenFLAP / Acorn",
    defaultTask: "syntax-cyk-membership",
    topic: "context-free-grammar",
  },
  structures: {
    name: "Data Structure Visualizations",
    path: "structures/index.html?algorithm=Tree.BST",
    topic: "bst-ordering",
  },
  systems: {
    name: "CPU Scheduler",
    path: "systems/index.html",
    topic: "cpu-turnaround-response",
  },
  networks: {
    name: "NetSim",
    path: "networks/index.html",
    topic: "cidr-prefix-match",
  },
};
