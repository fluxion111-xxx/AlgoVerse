const capstoneReplicaFixtures = {
  "stop-suppress": {target:2},
  "higher-request": {target:2},
  "heartbeat-no-truncate": {target:2},
  "conflicting-rewrite": {target:2},

  "vote-last-term": {target:2},
};
function seedCapstoneReplica(key,model,log) {
  const [leader,node]=model.servers;
  for(const server of model.servers){server.term=4;server.electionAlarm=180000;}
  leader.state="leader";
  leader.log=log([1,3,4]);
  leader.peers.forEach(peer=>{leader.nextIndex[peer]=4;leader.matchIndex[peer]=0;leader.heartbeatDue[peer]=80000;leader.rpcDue[peer]=80000;});
  node.log=log([1,3,3]);
  const append={type:"AppendEntries",direction:"request",from:1,to:2,sendTime:0,recvTime:3000,term:4,prevIndex:2,prevTerm:3,entries:[],commitIndex:0};
  switch(key){
    case "higher-request": node.state="candidate"; append.term=6;append.prevTerm=2; break;
    case "conflicting-rewrite": append.entries=log([4]);break;

    case "vote-last-term":
      model.messages=[{type:"RequestVote",direction:"request",from:3,to:2,sendTime:0,recvTime:3000,term:5,lastLogIndex:1,lastLogTerm:4}];
      return;
  }
  model.messages=[append];
}
