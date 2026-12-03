import {capstoneCircuits} from "./capstone-circuit-projects.mjs";

export const finalCircuits=[
  {"id":"digital-final-sticky","inputs":["Fault","Clear"],"state":["Q"],"next":["(Q|Fault)&!Clear"],"outputs":["Alarm"],"equations":["Q"],"trace":["10:1","00:1","11:0","00:0"]},
  {"id":"digital-final-handshake","inputs":["Send","Ack"],"state":["Req"],"next":["Req^Send"],"outputs":["Phase","Busy"],"equations":["Req","Req^Ack"],"trace":["10:11","00:11","01:10","11:01"]},
  {"id":"digital-final-stretch","inputs":["Strobe"],"state":["A","B"],"next":["Strobe","A"],"outputs":["Wide"],"equations":["A|B"],"trace":["1:1","0:1","0:0","1:1","1:1","0:1","0:0"]},
  {"id":"digital-final-synchronizer","inputs":["Async"],"state":["A","B"],"next":["Async","A"],"outputs":["First","Stable"],"equations":["A","B"],"trace":["1:10","0:01","0:00","1:10","1:11"]},
  {"id":"digital-final-serial-parity","inputs":["Bit","Reset"],"state":["Q"],"next":["(Q^Bit)&!Reset"],"outputs":["Odd"],"equations":["Q"],"trace":["10:1","00:1","10:0","10:1","11:0"]},
  {"id":"digital-final-parallel-shift","inputs":["Load","High","Low","In"],"state":["A","B"],"next":["(Load&High)|(!Load&B)","(Load&Low)|(!Load&In)"],"outputs":["Out","Tail"],"equations":["A","B"],"trace":["1100:10","0001:01","0000:10","0000:00","1010:01"]},
  {"id":"digital-final-credit","inputs":["Up","Down"],"state":["A","B"],"next":["A^((Up&!Down)&(!A&B)|((Down&!Up)&(A&!B)))","B^(((Up&!Down)&!(A&B))|((Down&!Up)&(A|B)))"],"outputs":["High","Low"],"equations":["A","B"],"trace":["10:01","10:10","10:11","10:11","01:10","01:01","01:00","01:00"]},
  {"id":"digital-final-stall-pipe","inputs":["Valid","Stall"],"state":["A","B"],"next":["(Stall&A)|(!Stall&Valid)","(Stall&B)|(!Stall&A)"],"outputs":["Stage1","Stage2"],"equations":["A","B"],"trace":["10:10","01:10","00:01","11:01","00:00"]},
  {"id":"digital-final-regbank","inputs":["WE","Addr","Data","Read"],"state":["A","B"],"next":["(A&!(WE&!Addr))|((WE&!Addr)&Data)","(B&!(WE&Addr))|((WE&Addr)&Data)"],"outputs":["Word0","Word1","Readout"],"equations":["A","B","(A&!Read)|(B&Read)"],"trace":["1010:101","1111:111","1001:011","0000:010"]},
  {"id":"digital-final-microsequencer","inputs":["Ready","Flush"],"state":["Exec"],"next":["(!Exec&Ready)&!Flush"],"outputs":["Fetch","Execute"],"equations":["!Exec","Exec"],"trace":["00:10","10:01","10:10","11:10","10:01"]},
  {"id":"digital-final-serial-adder","inputs":["A","B"],"state":["Carry","Sum"],"next":["(A&B)|(Carry&(A^B))","(A^B)^Carry"],"outputs":["C","S"],"equations":["Carry","Sum"],"trace":["11:10","10:10","00:01","01:01"]},
  {"id":"digital-final-last-writer","inputs":["Write","Data","Swap"],"state":["Sel","A","B"],"next":["Sel^Swap","(A&!(Write&Sel))|((Write&Sel)&Data)","(B&!(Write&!Sel))|((Write&!Sel)&Data)"],"outputs":["Front","Bank"],"equations":["(A&!Sel)|(B&Sel)","Sel"],"trace":["110:00","001:11","100:11","001:00"]},
  {"id":"digital-final-load-use","inputs":["Load","Used","Dest","Src"],"state":[],"next":[],"outputs":["Stall"],"equations":["((Load&Used)&Dest)&Src"],"trace":["1111:1","1011:0","1100:0","0111:0"]},
  {"id":"digital-final-flags","inputs":["N","V","Z"],"state":[],"next":[],"outputs":["Less","LE","Greater"],"equations":["N^V","(N^V)|Z","!((N^V)|Z)"],"trace":["100:110","110:001","001:010","010:110"]},
  {"id":"digital-final-round-even","inputs":["LSB","Guard","Sticky"],"state":[],"next":[],"outputs":["Round","Tie"],"equations":["Guard&(Sticky|LSB)","Guard&!Sticky"],"trace":["010:01","110:11","011:10","101:00"]},
  {"id":"digital-final-ecc-class","inputs":["S1","S2","Global"],"state":[],"next":[],"outputs":["Correct","Double","ParityBit"],"equations":["(S1|S2)&Global","(S1|S2)&!Global","!(S1|S2)&Global"],"trace":["000:000","101:100","110:010","001:001"]},
  {"id":"digital-final-mask-match","inputs":["K1","K0","M1","M0"],"state":[],"next":[],"outputs":["Hit","Exact"],"equations":["(M1|K1)&(M0|!K0)","K1&!K0"],"trace":["1000:11","1100:00","1101:10","0010:10"]},
  {"id":"digital-final-interrupt","inputs":["IRQ","Mask","NMI","Enable"],"state":[],"next":[],"outputs":["Normal","Urgent"],"equations":["((IRQ&!Mask)&Enable)&!NMI","NMI"],"trace":["1001:10","1101:00","1110:01","1011:01"]},
  {"id":"digital-final-instr","inputs":["O1","O0","Valid"],"state":[],"next":[],"outputs":["RegWrite","MemWrite","Illegal"],"equations":["Valid&!O1","Valid&(O1&!O0)","Valid&(O1&O0)"],"trace":["001:100","011:100","101:010","111:001","110:000"]},
  {"id":"digital-final-bus-fight","inputs":["EA","EB","A","B"],"state":[],"next":[],"outputs":["Conflict","Float"],"equations":["(EA&EB)&(A^B)","!(EA|EB)"],"trace":["1111:00","1110:10","0010:01","1001:00"]},
];
export function buildFinalCircuits(addProject){
 for(const c of [...finalCircuits,...capstoneCircuits]){
  const inputs=c.state.length?["CLK",...c.inputs]:c.inputs;
  addProject(c.id,inputs,c.outputs,(pins,out,gate,allocate)=>{
   const wires=new Map(inputs.map((name,i)=>[name,{pin:pins[i],stage:-1}]));
   const regs=c.state.map((name,i)=>allocate(name,i,pins[0]));
   regs.forEach((reg,i)=>wires.set(c.state[i],{pin:reg.pin,stage:-1}));
   function wire(expression){
    if(wires.has(expression))return wires.get(expression);
    const tokens=expression.match(/[A-Za-z][A-Za-z0-9]*|[!&|^()]/g);let index=0;
    function parse(min){
     const token=tokens[index++];let left;
     if(token==="("){left=parse(1);if(tokens[index++]!==")")throw Error(expression);}
     else if(token==="!"){const x=parse(4);left=emit("Not",x);}
     else {left=wires.get(token);if(!left)throw Error(token);}
     const precedence={"|":1,"^":2,"&":3};
     while(precedence[tokens[index]]>=min){const op=tokens[index++];left=emit({"&":"And","|":"Or","^":"Xor"}[op],left,parse(precedence[op]+1));}
     return left;
    }
    const result=parse(1);if(index!==tokens.length)throw Error(expression);return result;
   }
   function emit(type,a,b){const key=[type,a.pin,b?.pin].join("/");if(wires.has(key))return wires.get(key);const stage=1+Math.max(a.stage,b?.stage??-1);const v={stage,pin:gate(stage,type,"",a.pin,...(b?[b.pin]:[]))};wires.set(key,v);return v;}
   c.next.forEach((expr,i)=>regs[i].write(wire(expr).pin));
   c.equations.forEach((expr,i)=>out(i,wire(expr).pin));
  });
 }
}
