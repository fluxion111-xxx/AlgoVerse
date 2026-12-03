// One equation for each labelled output. Lower each expression to native two-input gates.
export const projects = [
  { id: "digital-r2-hamming", inputs: ["P1","P2","D","P4","X","Y","Z"], outputs: ["S1","S2","S4"], equations: ["((P1^D)^X)^Z","(P2^D)^(Y^Z)","(P4^X)^(Y^Z)"] },
  { id: "digital-r2-bcd", inputs: ["C","B3","B2","B1"], outputs: ["Adjust"], equations: ["C|(B3&(B2|B1))"] },
  { id: "digital-r2-mul", inputs: ["A1","A0","B1","B0"], outputs: ["P3","P2","P1","P0"], equations: ["((A1&B1)&((A1&B0)&(A0&B1)))","(A1&B1)^((A1&B0)&(A0&B1))","(A1&B0)^(A0&B1)","A0&B0"] },
  { id: "digital-r2-signed-less", inputs: ["A1","A0","B1","B0"], outputs: ["SignedLess","UnsignedLess"], equations: ["(A1&!B1)|(!(A1^B1)&(!A0&B0))","(!A1&B1)|(!(A1^B1)&(!A0&B0))"] },
  { id: "digital-r2-arbiter", inputs: ["ReqA","ReqB","Turn"], outputs: ["GrantA","GrantB"], equations: ["ReqA&(!ReqB|!Turn)","ReqB&(!ReqA|Turn)"] },
  { id: "digital-r2-ready", inputs: ["Full","InValid","OutReady"], outputs: ["InReady","Push","Pop","NextFull"], equations: ["!Full|OutReady","InValid&(!Full|OutReady)","Full&OutReady","(Full&!OutReady)|(InValid&(!Full|OutReady))"] },
  { id: "digital-r2-lfsr", inputs: ["Q2","Q1","Q0"], outputs: ["N2","N1","N0"], equations: ["Q1","Q0","Q2^Q0"] },
  { id: "digital-r2-booth", inputs: ["Q","Prev"], outputs: ["Add","Sub","Hold"], equations: ["!Q&Prev","Q&!Prev","!(Q^Prev)"] },
  { id: "digital-r2-onehot", inputs: ["A","B","C"], outputs: ["Empty","Multi","Valid"], equations: ["!((A|B)|C)","(A&B)|((A|B)&C)","((A|B)|C)&!((A&B)|((A|B)&C))"] },
  { id: "digital-r2-johnson", inputs: ["Q2","Q1","Q0"], outputs: ["N2","N1","N0"], equations: ["Q1","Q0","!Q2"] },
  { id: "digital-r2-edge", inputs: ["Old","Now","Enable"], outputs: ["Rise","Fall","Change"], equations: ["(!Old&Now)&Enable","(Old&!Now)&Enable","(Old^Now)&Enable"] },
  { id: "digital-r2-bypass", inputs: ["W1","W0","R1","R0","En"], outputs: ["Forward"], equations: ["(En&(W1|W0))&(!(W1^R1)&!(W0^R0))"] },
  { id: "digital-r2-align", inputs: ["Word","Half","Addr"], outputs: ["Low","High","Fault"], equations: ["Word|(!Addr&Half)","Word|(Addr&Half)","Word&Addr"] },
  { id: "digital-r2-seq101", inputs: ["Seen1","Seen10","Bit"], outputs: ["Next1","Next10","Hit"], equations: ["Bit","Seen1&!Bit","Seen10&Bit"] },
  { id: "digital-r2-crc", inputs: ["R2","R1","R0","Bit"], outputs: ["N2","N1","N0"], equations: ["R1","R0^(R2^Bit)","R2^Bit"] },
];
export function buildSecondCircuits(addProject) {
  for (const {id, inputs, outputs, equations} of projects) {
    addProject(id,inputs,outputs,(pins,out,gate)=>{
      const nodes = new Map(inputs.map((key,i)=>[key,{pin:pins[i],depth:-1}]));
      function build(text) {
        if(nodes.has(text)) return nodes.get(text);
        let depth = 0, split = -1;
        for(let i=0;i<text.length;i++) {
          if(text[i]==="(") depth++;
          else if(text[i]===")") depth--;
          else if(!depth && "&|^".includes(text[i])) {split=i; break;}
        }
        let result;
        if(split>=0) {
          const left=build(text.slice(0,split)), right=build(text.slice(split+1));
          const stage=Math.max(left.depth,right.depth)+1;
          result={pin:gate(stage,{"&":"And","|":"Or","^":"Xor"}[text[split]],text,left.pin,right.pin),depth:stage};
        } else if(text.startsWith("!")) {
          const child=build(text.slice(1));
          result={pin:gate(child.depth+1,"Not",text,child.pin),depth:child.depth+1};
        } else if(text.startsWith("(") && text.endsWith(")")) result=build(text.slice(1,-1));
        else throw Error("Unknown signal "+text);
        nodes.set(text,result);
        return result;
      }
      equations.forEach((text,i)=>out(i,build(text).pin));
    });
  }
}
