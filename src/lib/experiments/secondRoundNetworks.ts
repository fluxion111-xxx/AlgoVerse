import type {NativeCase} from "./nativeCaseLibrary";
const explanations:Record<string,readonly [string,string]>={
  "sw-multi":["上联口可学习多个源地址。","One uplink can be learned for several remote source MACs."],
  "gs-sniffer":["同序号时间差给出观测 RTT。","The difference between matching capture timestamps gives the observed round trip."],
  "arp-cache":["删除缓存后需重新解析邻居。","Deleting a learned mapping forces fresh neighbor resolution."],
  "vlan-access":["接入 VLAN 决定二层广播范围。","An access VLAN bounds the layer-two broadcast domain."],
  "ip-two-subnets":["两端都按直连处理才可往返。","Both endpoints need a valid return path after the mask change."],
  "ip-gateway":["回包也要有到源网段的出口。","Replies need a usable gateway to the original sender's subnet."],
  "static-2router":["路由器分别查询去程和回程。","Each router independently selects a next hop on the return journey."],
  "static-default":["更长的直连前缀优先。","A more specific connected prefix wins over the default route."],
  "rip-basic":["邻居通告改变路径表后才能转发。","Usable forward and return entries emerge from neighbor advertisements."],
  "udp-basics":["每个 UDP 载荷独立交付。","Each UDP payload is delivered as a separate datagram."],
  "tcp-reliability":["缺失段重发，接收流仍完整。","Retransmissions can coexist with complete ordered delivery to the receiver."],
};
export const secondNetworks:NativeCase[]=([
  ["sw-multi","级联交换机的远端口学习","Remote MACs on a shared uplink","比较两台交换机的上联口。跨交换机发送回显，多个远端 MAC 可指向同一口。","Ping across cascaded switches and compare learned uplink entries on both bridges."],
  ["gs-sniffer","从请求与回复实测链路时延","Measuring delay by pairing echo frames","按序号配对请求与回复。增加单程链路时延，再比较两包的时间差。","Pair echo requests and replies by sequence number. Increase one-way link delay and remeasure the timestamp difference."],
  ["arp-cache","静态邻居与动态缓存的寿命","Static and dynamic neighbor lifetimes","比较手工固定项与学习项。删除动态项后重发，定位新的地址解析。","Compare pinned and learned neighbors; delete the dynamic entry and capture fresh resolution."],
  ["vlan-access","同一交换机上的隔离矩阵","Reachability across access VLANs","对照同 VLAN 和异 VLAN 回显。改变接入口归属，再测可达矩阵。","Measure same- and cross-VLAN reachability, then reassign an access port and repeat."],
  ["ip-two-subnets","相同二层网络的掩码分歧","Mask disagreement on one broadcast domain","先看无路由时的失败。依次放宽两端掩码，分辨单向与双向直连判定。","Start without a route and widen each mask in turn. Check both directions of on-link classification."],
  ["ip-gateway","端系统默认网关的双向依赖","Asymmetric host gateway configuration","只配一端网关，再补另一端。用请求和回复定位缺失的回程。","Configure just one host gateway, then both. Locate the missing return path."],
  ["static-2router","去程与回程的独立路由项","Independent forward and reverse route entries","只补 R1 路由，跟踪请求。再补 R2 回程，对比端点结果。","Install the forward route alone, then add the reverse route and compare endpoint results."],
  ["static-default","末梢路由器的默认出口","A stub router's default exit","先查直连前缀。为末梢设置默认下一跳，区分本地与远端流量。","Inspect connected routes, configure the stub default and compare local and remote traffic."],
  ["rip-basic","距离向量的启动收敛","Cold-start convergence of a distance-vector table","从空动态表开始。记录首条 RIP 前缀与端到端可达之间的关系。","Start before convergence and trace learned prefixes through to the first successful round trip."],
  ["udp-basics","无连接报文的边界与顺序","Datagram boundaries without a connection","分别开启两次单报文监听。发送两种载荷，核对数据边界与握手帧数。","Rearm the one-shot listener for each datagram. Compare two payload boundaries and count handshake frames."],
  ["tcp-reliability","有损广域链路的完整交付","Reliable delivery across a lossy WAN","在有损链路传一笔定长数据。同时核对重传次数与接收端完成记录。","Transfer a fixed byte count across loss. Inspect retransmissions and the completion record together."],
] as const).map(([key,title,english,description,englishDescription])=>({id:"net-r2-"+key,space:"networks",level:["gs-sniffer","tcp-reliability","ip-two-subnets","rip-basic"].includes(key)?"高级":"进阶",title,english,description,englishDescription,runtime:"NetSim · 协议仿真",path:"networks/index.html?activity="+key,topicIds:["packet-routing"],steps:[description,"记录两次端点与链路结果。",explanations[key][0]],stepsEn:[englishDescription,"Record endpoint and link evidence before and after the change.",explanations[key][1]],reference:"/professional/networks/corresponding-source.zip"}));
