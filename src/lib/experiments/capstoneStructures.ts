import type { NativeCase } from "./nativeCaseLibrary";
const structures = [
  ["cycle-core","入度法定位未释放的环","A cyclic core left by indegree elimination","添加回边。看哪些顶点留在队外。","Add a back edge and inspect which vertices never become ready.","环与下游会滞留。","A cycle and its downstream remain blocked.","ToposortIndegree"],
  ["cycle-tail","环外前驱仍能被清除","Upstream vertices can exit before a cycle","剪掉环的下游出口。比较未释放集合。","Remove the downstream exit and compare blocked vertices.","未排序项不全在环内。","Unsorted vertices need not all belong to a cycle.","ToposortIndegree"],
  ["fork-order","拓扑逆后序与可替换顺序","Permutable branches in DFS topological order","对照两条独立工作线。添加交叉依赖。","Start with two independent branches and impose a cross-dependency.","跨边限制原可交换顺序。","A new cross-edge rules out formerly valid relative orders.","ToposortDFS"],
  ["redundant-edge","传递依赖不改变排程约束","A transitively implied dependency","移除跨两层直连。核对排序。","Remove a direct dependency already implied by a path.","间接路径已规定先后。","An existing path already constrains the relative order.","ToposortDFS"],
  ["dfs-bridge","深搜回退与分支入口","DFS backtracking and branch entry","剪去跨分支连边。记录访问先后。","Remove a cross-branch edge and record first visits.","回退后才扫描后续邻点。","Later neighbors wait until the current branch backtracks.","DFS"],
  ["dfs-reverse","反向遍历能追到哪些上游","Finding upstream dependencies on a reversed graph","翻转依赖方向。从零重新遍历。","Transpose all edges and restart at vertex zero.","转置使可达变为可逆向追踪。","A transpose swaps downstream and upstream reachability.","DFS"],
  ["dfs-cyclic","反向入口改变搜索父边","DFS parent choice in a directed ring","在闭环前增设入口。对照访问树。","Add an alternate entrance into a ring and compare parent edges.","同一可达集可产生不同父树。","Equal reachable sets can produce different DFS trees.","DFS"],
  ["mst-forest","无根森林自动独立合并","Kruskal produces a root-free forest","断开两个连通片，查并查集根。","Disconnect two components and count union-find roots.","每个连通片形成一棵树。","Each connected component yields its own tree.","Kruskal"],
  ["mst-weights","最短边局部排序与成本台阶","Kruskal ordering and critical price changes","让替代边低于在用边。重算总价。","Price an alternative below the current edge and recompute total cost.","变价到临界点才会换边。","Changing a price crosses a threshold before it replaces a tree edge.","Kruskal"],
] as const;
export const capstoneStructures: NativeCase[]=structures.map(([key,title,english,description,englishDescription,rule,ruleEn,algorithm])=>({
  id:"struct-cap-"+key, space:"structures", level:"高级", title, english, description, englishDescription,
  topicIds:[algorithm==="Kruskal"?"spanning-tree-cut":algorithm==="DFS"?"bfs-unweighted-distance":"topological-sort"],
  runtime:"Chalmers · "+algorithm, path:"structures/index.html?algorithm=Graph."+algorithm+"&lesson=struct-cap-"+key,
  steps:[description,"先画推测，再步进核对。",rule],
  stepsEn:[englishDescription,"Sketch a prediction and then step through both graphs.",ruleEn],
}));
