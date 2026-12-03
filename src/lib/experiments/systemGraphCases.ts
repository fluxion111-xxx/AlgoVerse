export const systemGraphCases = [
  { id:"wait-cycle", space:"systems", view:"system-graph", title:"等待图与死锁环", english:"Wait-for graphs and deadlock cycles",
    description:"连接等待者和资源持有者，区分环上的任务和被牵连的任务。", englishDescription:"Connect waiters to resource holders and distinguish cycle members from dependent tasks.",
    runtime:"Wait-for graph · Reachability", topicIds:["wait-for-cycle-detection"],
    steps:["从等待者点到持有者，添加或移除一条边。","移除 P2 到 P0 的边，观察环成员数。","恢复这条边，检查 P3 的状态。"],
    stepsEn:["Choose a waiter and then the holder to toggle an edge.","Remove P2 → P0 and inspect cycle membership.","Restore the edge and check P3."] },
  { id:"disk-scheduling", space:"systems", view:"system-graph", title:"磁头寻道与请求队列", english:"Disk-head travel and the request queue",
    description:"用同一串请求比较两种调度，从轨迹直接量出磁头移动距离。", englishDescription:"Give two policies the same queue and compare head motion in track units.",
    runtime:"Disk scheduler · FCFS / SSTF", topicIds:["hdd-seek-rotation-latency"],
    steps:["在轨迹图上比较两种策略的第一跳。","移动起始磁道，再逐步查看服务顺序。","在磁道尺上添加一个请求，比较总寻道距离。"],
    stepsEn:["Compare the first move of each policy on the graph.","Change the starting track and trace the service order.","Add a request on the track ruler and compare total seek distance."] },
] as const;
