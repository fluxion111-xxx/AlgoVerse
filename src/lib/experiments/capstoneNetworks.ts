import type { NativeCase } from "./nativeCaseLibrary";
export const capstoneNetRuns = [
  ["icmp-identity","gs-sniffer","Echo payload integrity","回显原样携回序号和数据","配对请求和回复。比较载荷字节。","Pair requests and replies by identifier; compare their original payloads.","回显改类型，保留请求数据。","Echo replies change type while preserving the original data.","traceroute-ttl-probes","PC-A","ping -c 1 -s 21 192.168.1.20","ping -c 1 -s 35 192.168.1.20"],
  ["tcp-open-close","tcp-handshake","Open listener versus reset response","空 TCP 端口与有监听端口","对比开放端口握手与关闭复位。","Compare an open connection with a closed port reset.","关闭端口用复位回应探测连接。","A closed virtual endpoint can reset a connection attempt.","tcp-three-way-sequence","Client","nc 10.0.0.2 9911 hello","nc 10.0.0.2 9912 hello"],
  ["tcp-mux","tcp-handshake","Distinct source ports for open sessions","同一服务的客户端端口隔离","重开同一服务。对比连接四元组。","Open independent connections to one listener and compare their tuples.","客户端源端口分开会话。","Client source ports distinguish simultaneous connections to one service.","tcp-three-way-sequence","Client","nc 10.0.0.2 9911 first","nc 10.0.0.2 9911 second"],
  ["http-status","tcp-handshake","HTTP application failure over a working TCP path","TCP 成功仍可能收到 HTTP 失败","在 Server 启动 httpd。请求存在和缺失的资源。","Start httpd on Server and request an existing and a missing resource.","传输连通与应用成功独立。","A successful transport connection can carry an application error.","tcp-three-way-sequence","Client","curl http://10.0.0.2/","curl http://10.0.0.2/missing"],
  ["http-persistence","tcp-handshake","Connection lifetime after the first response","持久请求与应答后的连接关闭","在 Server 启动 httpd。比较连接头与 FIN。","Start httpd and compare the connection header and FIN exchange.","连接政策影响何时发 FIN。","HTTP connection policy affects when the transport closes.","tcp-three-way-sequence","Client","curl http://10.0.0.2/","curl -0 http://10.0.0.2/"],
  ["dns-referral","dns-recursive","Referral authority versus an answer","DNS 上级转介与最终答案","向上级和权威问同一记录。","Ask the parent and authoritative servers for the same record.","转介把名称委派给下一层。","A referral names the next authority instead of returning the requested address.","dns-recursive-iterative","Client","dig @10.1.0.2 A example.com","dig @10.1.0.3 A example.com"],
] as const;
export const capstoneNetworks: NativeCase[]=capstoneNetRuns.map(([key,base,english,title,description,englishDescription,rule,ruleEn,topic,host,a,b])=>({
  id:"net-cap-"+key, space:"networks", level:"高级", title, english, description, englishDescription, runtime:"NetSim · 协议仿真",
  topicIds:[topic], path:"networks/index.html?activity=cap-"+key, reference:"/professional/networks/corresponding-source.zip",
  steps:[description,host+" · "+a+" / "+b,rule],
  stepsEn:[englishDescription,host+" · "+a+" / "+b,ruleEn]
}));
