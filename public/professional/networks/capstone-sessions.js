const capstoneNetCases = {
  "cap-icmp-identity": {
    "base": "gs-sniffer",
    "english": "Echo payload integrity",
    "title": "回显原样携回序号和数据",
    "host": "PC-A",
    "commands": [
      "ping -c 1 -s 21 192.168.1.20",
      "ping -c 1 -s 35 192.168.1.20"
    ]
  },
  "cap-tcp-open-close": {
    "base": "tcp-handshake",
    "english": "Open listener versus reset response",
    "title": "空 TCP 端口与有监听端口",
    "host": "Client",
    "commands": [
      "nc 10.0.0.2 9911 hello",
      "nc 10.0.0.2 9912 hello"
    ]
  },
  "cap-tcp-mux": {
    "base": "tcp-handshake",
    "english": "Distinct source ports for open sessions",
    "title": "同一服务的客户端端口隔离",
    "host": "Client",
    "commands": [
      "nc 10.0.0.2 9911 first",
      "nc 10.0.0.2 9911 second"
    ]
  },
  "cap-http-status": {
    "base": "tcp-handshake",
    "english": "HTTP application failure over a working TCP path",
    "title": "TCP 成功仍可能收到 HTTP 失败",
    "host": "Client",
    "commands": [
      "curl http://10.0.0.2/",
      "curl http://10.0.0.2/missing"
    ]
  },
  "cap-http-persistence": {
    "base": "tcp-handshake",
    "english": "Connection lifetime after the first response",
    "title": "持久请求与应答后的连接关闭",
    "host": "Client",
    "commands": [
      "curl http://10.0.0.2/",
      "curl -0 http://10.0.0.2/"
    ]
  },
  "cap-dns-referral": {
    "base": "dns-recursive",
    "english": "Referral authority versus an answer",
    "title": "DNS 上级转介与最终答案",
    "host": "Client",
    "commands": [
      "dig @10.1.0.2 A example.com",
      "dig @10.1.0.3 A example.com"
    ]
  }
};
