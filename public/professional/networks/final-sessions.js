// Author native NetSim sessions using the upstream topology builders and wire-format v1.
const finalNetCases = {
  "final-serialize": {"base":"gs-sniffer","title":"带宽与序列化斜率","english":"Serialization time per payload byte","host":"PC-A","commands":["ping -c 1 -s 64 192.168.1.20","ping -c 1 -s 1024 192.168.1.20"]},
  "final-overhead": {"base":"gs-sniffer","title":"有效载荷的逐层开销","english":"Payload efficiency across layers","host":"PC-A","commands":["ping -c 1 -s 16 192.168.1.20","ping -c 1 -s 256 192.168.1.20"]},
  "final-hop-mac": {"base":"icmp-traceroute","title":"跨跳重写的以太网地址","english":"Hop-local Ethernet identities","host":"PC-A","commands":["ping -c 1 10.0.2.10","ping -c 1 10.0.12.2"]},
  "final-checksum": {"base":"icmp-traceroute","title":"转发前后的 IPv4 首部校验","english":"IPv4 checksum across forwarding hops","host":"PC-A","commands":["ping -c 1 -t 9 10.0.2.10","ping -c 1 -t 20 10.0.2.10"]},
  "final-ttl-quote": {"base":"icmp-traceroute","title":"超时回报中的原始报文","english":"Original packets quoted by time exceeded","host":"PC-A","commands":["ping -c 1 -t 1 10.0.2.10","ping -c 1 -t 2 10.0.2.10"]},
  "final-frag-tail": {"base":"frag-basic","title":"末片余数与字节对齐","english":"Fragment tail length and alignment","host":"PC-A","commands":["ping -c 1 -s 1001 10.0.2.10","ping -c 1 -s 1010 10.0.2.10"]},
  "final-frag-id": {"base":"frag-basic","title":"重组键与相邻数据报","english":"Reassembly keys for adjacent datagrams","host":"PC-A","commands":["ping -c 2 -s 840 10.0.2.10","ping -c 1 -s 220 10.0.2.10"]},
  "final-mtu-dir": {"base":"frag-basic","title":"不对称接口的单向分片","english":"Asymmetric fragmentation on a duplex link","host":"PC-A","commands":["ping -c 1 -s 880 10.0.2.10","ping -c 1 -s 128 10.0.2.10"]},
  "final-refragment": {"base":"frag-basic","title":"下游二次分片的偏移继承","english":"Refragmentation at a second bottleneck","host":"PC-A","commands":["ping -c 1 -s 1100 10.0.2.10","ping -c 1 -s 280 10.0.2.10"]},
  "final-ports": {"base":"udp-basics","title":"同主机双端口分流","english":"Demultiplexing two datagram services","host":"Client","commands":["nc 10.0.0.2 8001 -u alpha","nc 10.0.0.2 8002 -u beta"]},
  "final-udp-quote": {"base":"udp-basics","title":"端口不可达的传输层引文","english":"Transport header in a port-unreachable error","host":"Client","commands":["nc 10.0.0.2 8051 -u alpha","nc 10.0.0.2 8052 -u beta"]},
  "final-dns-name": {"base":"dns-recursive","title":"权威区的存在与不存在","english":"Authoritative negative answers","host":"Client","commands":["dig @10.1.0.3 A mail.example.com","dig @10.1.0.3 A absent.example.com"]},
  "final-dns-type": {"base":"dns-recursive","title":"别名与地址记录的类型","english":"Alias and address record types","host":"Client","commands":["dig @10.1.0.3 CNAME www.example.com","dig @10.1.0.3 A example.com"]},
  "final-http-head": {"base":"tcp-handshake","title":"HTTP 首部请求与正文开销","english":"HTTP HEAD versus GET on the wire","host":"Client","commands":["curl -I http://10.0.0.2/","curl http://10.0.0.2/"]},
  "final-tcp-sequence": {"base":"tcp-handshake","title":"字节流的累计确认边界","english":"Cumulative ACKs for application bytes","host":"Client","commands":["nc 10.0.0.2 9900 abc","nc 10.0.0.2 9900 abcdefghijk"]}
};
function finalNetworkSession(id) {
  const lesson=finalNetCases[id]??capstoneNetCases[id], file=JSON.parse(window.__labs.build(lesson.base)), st=file.state;
  const byName=name=>Object.values(st.nodes).find(n=>n.name===name);
  const links=Object.values(st.links);
  for (const link of links) {
    if(!Object.values(st.sniffers).some(s=>s.linkId===link.id)){
      const tap=st.nextSnifferId++;
      st.sniffers[tap]={id:tap,linkId:link.id,frames:[],nextN:1,captureFilter:"",maxFrames:5000,total:0};
    }
    if(id==="final-serialize"){link.bandwidthBps=128000;link.bandwidthBpsRev=128000;link.delayUs=2000;}
  }
  if(["final-frag-tail","final-frag-id","final-mtu-dir","final-refragment"].includes(id)) {
    const first=byName("R1").ifaces[1], second=byName("R2").ifaces[0];
    first.mtu=id==="final-refragment"?620:404;
    second.mtu=id==="final-mtu-dir"?1500:first.mtu;
    st.links[first.linkId].mtu=1500;
    if(id==="final-refragment")byName("R2").ifaces[1].mtu=324;
  }
  st.scenario={id,title:document.documentElement.lang==="en"?lesson.english:lesson.title,description:lesson.host+" · "+lesson.commands.join(" / "),checks:[]};
  return JSON.stringify(file);
}
