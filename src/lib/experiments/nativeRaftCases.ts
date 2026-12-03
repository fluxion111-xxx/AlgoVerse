export const nativeRaftCases = [
  { id: "raft-leader-failover", space: "events", title: "领导者故障与任期更替", english: "Leader failure and a new term",
    description: "暂停当前领导者，观察其他节点如何投票，并比较新旧任期。", englishDescription: "Stop the elected leader and follow votes, roles and terms as a new leader emerges.",
    runtime: "RaftScope", path: "events/index.html?activity=leader-failover", topicIds: ["raft-election-term", "majority-quorum-intersection"],
    steps: ["等五节点选出领导者。", "暂停领导者，对比新旧任期与节点。", "恢复停机节点，观察它重新加入集群。"],
    stepsEn: ["Wait for the five nodes to elect a leader.", "Stop that leader and compare the new term and leader ID.", "Resume stopped nodes and follow the former leader as it rejoins."] },
  { id: "raft-quorum-commit", space: "events", title: "失去多数派后的日志提交", english: "Quorum loss and log commitment",
    description: "比较五节点完整、仅剩两节点、恢复多数后的日志长度和提交位置。", englishDescription: "Compare append and commit as three followers leave and then rejoin the five-server simulation.",
    runtime: "RaftScope", path: "events/index.html?activity=quorum-commit", topicIds: ["raft-current-term-commit", "majority-quorum-intersection"],
    steps: ["发送一条请求，观察领导者的日志与提交位置。", "暂停三个跟随者，再发送请求。比较日志与提交位置。", "恢复停机节点，检查多数复制后提交位置是否推进。"],
    stepsEn: ["Send a request and compare the leader's log and commit index.", "Stop three followers, submit again and compare append with commit.", "Restore the stopped nodes and check whether the commit index advances."] },
] as const;
