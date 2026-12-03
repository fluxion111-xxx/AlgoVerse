// Start the native state machine with in-flight replies or a due append. Time is simulated.
window.avFinalReplication=(key,model,log)=>{
 const leader=model.servers[0], peer=model.servers[1];
 for(const n of model.servers){n.term=4;n.electionAlarm=180000;}
 leader.state="leader";leader.votedFor=1;leader.log=log([2,3,4,4,4,4]);
 leader.peers.forEach(p=>{leader.nextIndex[p]=7;leader.matchIndex[p]=0;leader.heartbeatDue[p]=80000;leader.rpcDue[p]=80000;});
 const ack=(from,time,index,success=true,term=4)=>({type:"AppendEntries",direction:"reply",from,to:1,sendTime:0,recvTime:time,term,success,matchIndex:index});
 model.messages=[];
 switch(key){
 case "ack-order":peer.log=log([2,3,4,4]);model.messages=[ack(2,2000,4),ack(2,4000,2)];break;
 case "floor":leader.nextIndex[2]=1;model.messages=[ack(2,2500,0,false)];break;
 case "quorum":leader.matchIndex[2]=5;peer.log=log([2,3,4,4,4]);model.servers[2].log=log([2,3,4]);model.messages=[ack(3,2500,3)];break;
 case "duplicate":peer.log=log([2,3,4,4]);model.messages=[ack(2,2000,4),ack(2,4000,4)];break;
 case "lost-role":model.servers[2].term=5;model.messages=[ack(3,2000,0,false,5),ack(2,4000,2)];break;
 case "probe":leader.nextIndex[2]=5;leader.rpcDue[2]=0;break;
 case "cap":leader.commitIndex=6;leader.matchIndex[3]=6;leader.matchIndex[4]=6;model.servers[2].log=log([2,3,4,4,4,4]);model.servers[3].log=log([2,3,4,4,4,4]);leader.nextIndex[2]=1;leader.rpcDue[2]=0;break;
 case "peer-isolation":leader.nextIndex[2]=5;leader.nextIndex[3]=3;model.messages=[ack(2,2500,0,false)];break;
 }
};
