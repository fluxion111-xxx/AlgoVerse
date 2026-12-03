import type {NativeCase} from "./nativeCaseLibrary";
export const finalStructures:NativeCase[] = ([
  ["relax","Dijkstra","发现目标就终止的代价","The cost of stopping at first discovery","记录首次发现 5 的报价。继续到标号确定。换图核对能否早停。","Record the first offer for 5 and its settled distance. Compare when early exit would return a wrong cost.","5","9"],
  ["hop","Dijkstra","跳数与费用的路线冲突","Fewest hops versus least weight","对比直连捷径与三段轻边。记录到 7 的总费用。","Compare the direct edge with three light edges on the way to 7.","7","4"],
  ["direction","Dijkstra","单向接驳与可达边界","A one-way transfer boundary","翻转接驳边。找出此前不可达的终点。","Reverse the transfer edge and locate newly reachable terminals.","-1","8"],
  ["cut","Prim","唯一跨割边的必选性","A forced cut edge","在左右两簇中选轻边。再加入第二座桥，比较树权。","Connect the two clusters, then introduce a competing bridge and total the tree.","14","10"],
  ["cycle","Prim","环上重边的排除","Excluding the heaviest cycle edge","改变环的最重边。核对哪条旧树边被换出。","Lower the heavy edge and identify the displaced tree edge.","8","6"],
  ["forest","Prim","断开图的局部生成树","A rooted tree in a disconnected graph","从 0 开始数已知顶点。接通两个分量，再数树边。","Count known vertices from 0 before and after bridging the components.","6","18"],
  ["broadcast","BFS","单向广播的覆盖缺口","Broadcast coverage across a one-way bridge","对照访问位图。翻转桥的方向，统计覆盖范围。","Reverse the one-way bridge and count the broadcast footprint.","4","7"],
  ["island","BFS","旁路能否绕过割点","A bypass around an unavailable hub","撤去中枢出口。沿旁路核对失联的顶点。","Withdraw the hub exit, add the bypass, and identify the isolated vertex.","6","7"],
  ["asym","Floyd","往返距离不对称","Asymmetric round-trip costs","分别读取 0→5 与 5→0。只缩短回程。","Inspect both directions and shorten only the return route.","10","5"],
  ["relay","Floyd","中继闭包的两次更新","Successive improvements in metric closure","跟踪同一格经过两个中继的改写。翻转第二条接驳边。","Track two successive improvements to one cell before reversing a transfer edge.","7","12"],
  ["positive-cycle","Floyd","从两段距离重建闭合路线","Reconstructing the cost of a closed walk","先读 0→1 的 2。再读 1→0 的 7。相加得到回路费用。断边后重算。","Read 0→1 and 1→0 separately, sum their costs, then break the return edge.","7","-1"],
  ["terminal","Floyd","单向终端的行列差异","Rows and columns of a sink","对照终端所在行和列。补上出口，追踪新的回程。","Compare the sink row and column before and after adding an exit.","-1","6"]
] as const).map(([key,algorithm,title,english,description,englishDescription,a,b])=>({
  id:"struct-final-"+key,space:"structures",title,english,description,englishDescription,level:"高级",runtime:"Chalmers · "+algorithm,
  topicIds:[algorithm==="Prim"?"spanning-tree-cut":algorithm==="Floyd"?"floyd-warshall-intermediate":algorithm==="BFS"?"bfs-unweighted-distance":"edge-relaxation"],path:"structures/index.html?algorithm=Graph."+algorithm+"&lesson=struct-final-"+key,
  steps:[description,"切换 A、B 并运行。", "核对"+(algorithm==="Prim"?"树边总权":algorithm==="BFS"?"可达点数":"目标距离")+"："+a+" → "+b+"。−1 表示不可达。"],
  stepsEn:[englishDescription,"Run both networks and compare "+(algorithm==="Prim"?"tree weight":algorithm==="BFS"?"reachable vertices":"the target distance")+" ("+a+" → "+b+"). A missing path uses −1."],
  reference:"/professional/structures/AlgorithmLibrary/Graph/"+(["Prim","Dijkstra"].includes(algorithm)?"DijkstraPrim":algorithm)+".js"
}));
