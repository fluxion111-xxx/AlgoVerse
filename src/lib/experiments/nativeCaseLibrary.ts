import { classroomCases } from "./classroomCases";
import { visualAnalysisCases } from "./visualAnalysisCases";
import { nativeDatabaseCases } from "./nativeDatabaseCases";
import { secondSqlCourses } from "./secondRoundSql";
import {finalSqlCourses} from "./finalSql";
import {capstoneSqlCourses} from "./capstoneSql";
import { nativePrograms } from "./nativePrograms";
import { gitGraphCases, gitReuseCases } from "./gitGraphCases";
import {finalGit} from "./finalGit";
import {capstoneGit} from "./capstoneGit";
import { secondGit } from "./secondRoundGit";
import { finalParser } from "./finalParser";
import { capstoneParser } from "./capstoneParser";
import { secondParser } from "./secondRoundParser";
import { finalStructures } from "./finalStructures";
import { capstoneStructures } from "./capstoneStructures";
import { secondStructures } from "./secondRoundStructures";
import { nativeStructureCases } from "./nativeStructureCases";
import { systemGraphCases } from "./systemGraphCases";
import { systemReuseCases } from "./systemReuseCases";
import { finalSystems } from "./finalSystems";
import { capstoneSystemCourses } from "./capstoneSystems";
import { secondCpu } from "./secondRoundSystems";
import { nativeRaftCases } from "./nativeRaftCases";
import { raftReuseCases } from "./raftReuseCases";
import {finalEvents} from "./finalEvents";
import {capstoneEvents} from "./capstoneEvents";
import { secondRaft } from "./secondRoundRaft";
import { nativeModelCases } from "./nativeModelCases";
import { nativeCircuitCases } from "./nativeCircuitCases";
import { renderClassrooms } from "./renderClassrooms";
import { focusedRoomCases } from "./focusedRoomCases";
import { advancedGraphicsCases } from "./advancedGraphics";
import type { CaseLevel } from "./caseLevels";
import { structureDeepCases } from "./structureDeepCases";
import { networkDeepCases } from "./networkDeepCases";
import { finalNetworks } from "./finalNetworks";
import { capstoneNetworks } from "./capstoneNetworks";
import { secondNetworks } from "./secondRoundNetworks";
import { databaseDeepCases, databaseReuseCases } from "./databaseDeepCases";
import { circuitDeepCases } from "./circuitDeepCases";
import { secondRoundCircuits } from "./secondRoundCircuits";
import { finalCircuits } from "./finalCircuits";
import { capstoneCircuits } from "./capstoneCircuits";
import { analysisDeepCases, parserReuseCases } from "./analysisDeepCases";
import { trainingDeepCases } from "./trainingDeepCases";
import { secondTraining } from "./secondRoundTraining";
import {finalTraining} from "./finalTraining";
import {capstoneTraining} from "./capstoneTraining";

export type NativeCase = {
  id: string; space: "structures" | "networks" | "programming" | "compiler" | "graphics" | "database" | "git" | "events" | "circuits" | "systems" | "learning";
  title: string; english: string; description: string; englishDescription?: string;
  runtime: string; path?: string; sql?: string; view?: "git-index" | "clocks" | "program" | "system-graph" | "model-inspect" | "render-studio" | "render-advanced" | "paging" | "resources"; language?: string;
  topicIds: readonly string[]; steps: readonly string[]; stepsEn?: readonly string[];
  level?: CaseLevel; reference?: string;
};

const structures = "Chalmers · Data Structure Visualizations";
const network = "NetSim";

export const nativeCaseLibrary: readonly NativeCase[] = [
  { id:"transaction-concurrency", space:"database", title:"单会话事务的提交与回滚", english:"Commit and rollback in one session",
    description:"在同一连接中更新账户，观察提交与回滚后的余额。", englishDescription:"Update an account on one connection and compare rollback and commit.",
    runtime:"PGlite", sql:"SELECT * FROM accounts ORDER BY id;", topicIds:["transactions"],
    steps:["查看起始余额。","开始事务，扣款后回滚。","再次扣款并提交，对比余额。"],
    stepsEn:["Inspect starting balances.","Begin, debit, and roll back.","Repeat and commit. Compare balances."] },
  { id:"hash-collisions", space:"structures", title:"同桶冲突与链地址查找", english:"Collisions with separate chaining",
    description:"在 13 个桶中插入 1 和 14，观察同一桶内的查找与删除。", englishDescription:"Insert 1 and 14 into a 13-bucket table and follow the linked chain.",
    runtime:structures, path:"structures/index.html?algorithm=Hash.SeparateChaining", topicIds:["modular-hash-stride","hash-table-load-factor"],
    steps:["选择整数键与 13 个桶。","插入 1 和 14。","删除其中一个，再查另一个。"],
    stepsEn:["Choose integer keys and 13 buckets.","Insert 1 and 14.","Delete one and find the other."] },
  ...classroomCases,
  ...renderClassrooms,
  ...advancedGraphicsCases,
  ...focusedRoomCases,
  ...visualAnalysisCases,
  ...nativeDatabaseCases,
  ...secondSqlCourses,
  ...finalSqlCourses,
  ...capstoneSqlCourses,
  ...databaseDeepCases,
  ...databaseReuseCases,
  ...nativePrograms,
  ...gitGraphCases,
  ...gitReuseCases,
  ...secondGit,
  ...finalGit,
  ...capstoneGit,
  ...nativeStructureCases,
  ...structureDeepCases,
  ...secondStructures,
  ...finalStructures,
  ...capstoneStructures,
  ...networkDeepCases,
  ...secondNetworks,
  ...finalNetworks,
  ...capstoneNetworks,
  ...systemGraphCases,
  ...systemReuseCases,
  ...secondCpu,
  ...finalSystems,
  ...capstoneSystemCourses,
  ...nativeRaftCases,
  ...raftReuseCases,
  ...secondRaft,
  ...finalEvents,
  ...capstoneEvents,
  ...nativeModelCases,
  ...nativeCircuitCases,
  ...circuitDeepCases,
  ...secondRoundCircuits,
  ...finalCircuits,
  ...capstoneCircuits,
  ...analysisDeepCases,
  ...parserReuseCases,
  ...secondParser,
  ...finalParser,
  ...capstoneParser,
  ...trainingDeepCases,
  ...secondTraining,
  ...finalTraining,
  ...capstoneTraining,
  { id: "stack-push-pop", space: "structures", title: "数组栈与栈顶移动", english: "Array stack: push and pop",
    englishDescription: "Push two values, pop one and follow the top index.", stepsEn: ["Push 4, then 9.", "Pop once and check the returned value and the new top.", "Keep popping until the stack is empty."],
    description: "先压入两个值，再弹出。观察栈顶如何移动。", runtime: structures, path: "structures/index.html?algorithm=Stack.Array",
    topicIds: ["stack-lifo"], steps: ["压入 4，再压入 9。", "弹出一次，检查结果与新的栈顶。", "继续弹出，直到为空。"] },
  { id: "ring-queue-wrap", space: "structures", title: "循环队列与下标回绕", english: "Circular queue: index wraparound",
    englishDescription: "Enqueue and dequeue repeatedly to watch the tail wrap around the array.", stepsEn: ["Enqueue 1, 2 and 3.", "Dequeue once and check first-in, first-out order.", "Repeat enqueue and dequeue until the tail passes the last array slot."],
    description: "重复入队和出队，让下标绕回数组开头。", runtime: structures, path: "structures/index.html?algorithm=Queue.Array",
    topicIds: ["ring-queue"], steps: ["按序入队 1、2、3。", "出队，检查先进先出的顺序。", "重复入队与出队，观察队尾跨过数组末端。"] },
  { id: "avl-insert-rotation", space: "structures", title: "AVL 插入与旋转", english: "AVL insertion and rotations",
    englishDescription: "Trigger single and double rotations and compare their roots.", stepsEn: ["Insert 30, 20 and 10. Inspect the root.", "Clear the tree. Insert 30, 10 and 20.", "Step through the double rotation and check the in-order sequence."],
    description: "制造单旋或双旋，观察根节点变化。", runtime: structures, path: "structures/index.html?algorithm=Tree.AVL",
    topicIds: ["avl-rotations"], steps: ["插入 30、20、10，检查根节点。", "清空后插入 30、10、20。", "逐步查看两次旋转，再核对中序。"] },
  { id: "red-black-insert", space: "structures", title: "红黑树插入与变色", english: "Red-black tree insertion and recoloring",
    englishDescription: "Insert keys and trace how recoloring resolves a red-parent conflict.", stepsEn: ["Insert 10, 5 and 15.", "Insert 1 and watch the colors change.", "Count the black nodes along paths from the root to the empty leaves."],
    description: "插入新键，跟踪红节点冲突与变色。", runtime: structures, path: "structures/index.html?algorithm=Tree.RedBlack",
    topicIds: ["red-black-black-height"], steps: ["插入 10、5、15。", "插入 1 并观察变色。", "比较从根到空叶的黑高。"] },
  { id: "net-arp-resolution", space: "networks", title: "ARP 请求、应答与缓存", english: "ARP request, reply and cache",
    englishDescription: "Send a virtual ping and inspect the ARP broadcast, reply and cached mapping.", stepsEn: ["Inspect PC-A's ARP cache before sending traffic.", "Ping PC-B from PC-A.", "Inspect the request and reply in the packet capture."],
    description: "先发一次虚拟 Ping，再观察 ARP 广播和单播。", runtime: network, path: "networks/index.html?activity=arp-resolve",
    topicIds: ["arp-next-hop-resolution"], steps: ["先看看 PC-A 的空缓存。", "从 PC-A Ping PC-B。", "在抓包视图对比请求与应答。"] },
  { id: "net-vlan-trunk", space: "networks", title: "VLAN 中继与 802.1Q 标签", english: "VLAN trunk and 802.1Q tags",
    englishDescription: "Send a frame across two switches and inspect its VLAN tag on the trunk.", stepsEn: ["Inspect the trunk ports on both switches.", "Ping PC-B from PC-A.", "Read the VLAN ID of the frame on the trunk."],
    description: "跨交换机发送数据，在中继链路查看 VLAN 标签。", runtime: network, path: "networks/index.html?activity=vlan-trunk",
    topicIds: ["vlan-trunk-tag"], steps: ["核对两个交换机的中继端口。", "从 PC-A Ping PC-B。", "检查中继帧的 VLAN ID。"] },
  { id: "net-dns-hierarchy", space: "networks", title: "DNS 递归查询与逐级转介", english: "DNS resolution through the hierarchy",
    englishDescription: "Trace a resolver from the root to a top-level domain and an authoritative server.", stepsEn: ["Look up www.example.com on the simulated client.", "Follow each referral in the resolver's queries.", "Inspect the CNAME and A records."],
    description: "从客户端查询名称，跟踪根、顶级域和权威服务器。", runtime: network, path: "networks/index.html?activity=dns-recursive",
    topicIds: ["dns-recursive-iterative", "dns-cname-alias-chain"], steps: ["在客户端查询 www.example.com。", "看解析器依次向谁转介。", "核对 CNAME 与 A 记录。"] },
  { id: "net-ttl-traceroute", space: "networks", title: "TTL 与逐跳探测", english: "TTL and traceroute",
    englishDescription: "Expire a probe at the first router, then discover successive hops in the simulated path.", stepsEn: ["Probe the virtual server with a TTL of 1.", "Inspect the first router's ICMP Time Exceeded message.", "Run traceroute and compare the subsequent hops."],
    description: "在本地虚拟拓扑中触发 TTL 超时，逐跳识别路由器。", runtime: network, path: "networks/index.html?activity=icmp-traceroute",
    topicIds: ["traceroute-ttl-probes"], steps: ["向虚拟服务器发送 TTL 为 1 的探测。", "检查第一跳的 ICMP 超时。", "执行 traceroute，对比后续各跳。"] },
  { id: "net-path-mtu", space: "networks", title: "路径 MTU 与禁止分片", english: "Path MTU and the Don't Fragment flag",
    englishDescription: "Vary packet size and observe how the path MTU interacts with the DF flag.", stepsEn: ["Send a large packet with DF set.", "Inspect the router's fragmentation-needed response.", "Reduce the packet size and test delivery again."],
    description: "换发包大小，观察路径中较小的 MTU 何时触发错误。", runtime: network, path: "networks/index.html?activity=frag-pmtud",
    topicIds: ["pmtu-size-dependent-stall"], steps: ["发送带 DF 标记的大包。", "确认路由器返回分片提示。", "缩小报文再次验证连通性。"] },
];
