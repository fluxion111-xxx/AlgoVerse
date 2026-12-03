// Synthetic in-flight RPCs; delivery, responses, elections and replication run in RaftScope.
window.avRaftPacketFixture = function(mode, model, log, listOnly) {
  const sender=model?.servers[0], voter=model?.servers[1];
  const vote=()=>({type:"RequestVote",direction:"request",term:sender.term,lastLogTerm:sender.log.at(-1)?.term??0,lastLogIndex:sender.log.length});
  const append=(extra={})=>({type:"AppendEntries",direction:"request",term:3,prevIndex:0,prevTerm:0,entries:[],commitIndex:0,...extra});
  const packets={
    "repeat-vote": () => { voter.votedFor=1; return vote(); },
    "second-vote": () => { voter.votedFor=3; return vote(); },
    "newer-tail": () => { voter.log=log([1,1,1]);sender.log=log([2]); return vote(); },
    "tie-length": () => { voter.log=log([1,2]);sender.log=log([1,2,2]); return vote(); },
    "obsolete-vote": () => { voter.term=4; return vote(); },
    "stale-endorsement": () => { voter.state='candidate';voter.votedFor=2; return {type:"RequestVote",direction:"reply",term:2,granted:true}; },
    "duplicate-endorsement": () => { voter.state='candidate';voter.votedFor=2; return [{type:"RequestVote",direction:"reply",term:3,granted:true},{type:"RequestVote",direction:"reply",term:3,granted:true}]; },
    "candidate-pulse": () => { voter.state='candidate';voter.votedFor=2; return append(); },
    "old-pulse": () => { voter.electionAlarm=150000; return append({term:2}); },
    "empty-suffix": () => { voter.log=log([1,2,2]); return append({prevIndex:1,prevTerm:1}); },
    "entry-retry": () => { voter.log=log([1,3]); return append({prevIndex:1,prevTerm:1,entries:log([3])}); },
    "commit-floor": () => { voter.log=log([1,2,3]);voter.commitIndex=2; return append({prevIndex:2,prevTerm:2,commitIndex:1}); },
    "missing-prefix": () => { voter.log=log([1]); return append({prevIndex:2,prevTerm:2,entries:log([3]),commitIndex:2}); },
    "same-index": () => { voter.log=log([1,2]); return append({prevIndex:2,prevTerm:1,entries:log([3])}); },
    "overwrite": () => { voter.log=log([1,1,2,2]); return append({prevIndex:1,prevTerm:1,entries:log([3])}); },
  };
  if(listOnly) return Object.keys(packets);
  for(const node of model.servers){node.term=3;node.electionAlarm=150000;}
  const value=packets[mode.slice(3)]();
  const messages=Array.isArray(value)?value:[value];
  const first=messages[0];
  if(first.direction==="request" && first.type==="RequestVote"){
    sender.state="candidate";sender.votedFor=sender.id;
  }
  if(first.direction==="request" && first.type==="AppendEntries"){
    sender.state="leader";sender.term=first.term;
    const prefix=Array.from({length:first.prevIndex},(_,i)=>voter.log[i]?.term??first.prevTerm);
    if(prefix.length) prefix[prefix.length-1]=first.prevTerm;
    sender.log=log(prefix).concat(first.entries);
    sender.commitIndex=first.commitIndex;
    for(const peer of sender.peers){
      sender.nextIndex[peer]=sender.log.length+1;
      sender.rpcDue[peer]=50000;sender.heartbeatDue[peer]=50000;
    }
  }
  model.messages=messages.map(message=>({...message,from:1,to:2,sendTime:0,recvTime:4000}));
};
