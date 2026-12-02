import type { StudioTask } from "./types";
import type { GateType, Wire } from "./netlist";

const n = (id:string,type:GateType,x:number,y:number) => ({id,type,x,y});
const net = (nodes:ReturnType<typeof n>[],wires:Wire[]) => JSON.stringify({nodes,wires});

export const circuitTasks: StudioTask[] = [
  { id:"digital-full-adder", title:"一位全加器", description:"接好和位与进位。", topicIds:["binary-full-adder"],
    goal:"做出两个正确的输出",steps:["切换三个输入","追踪进位的来源","验证八组输入"],challenge:"少一个与门会错在哪组？",
    starter:net([n("a","Input",6,14),n("b","Input",6,49),n("cin","Input",6,84),n("x1","Xor",28,20),n("a1","And",29,64),
      n("x2","Xor",52,13),n("a2","And",51,83),n("or","Or",73,63),n("sum","Output",92,14),n("carry","Output",92,64)],
      [["a","x1",0],["b","x1",1],["a","a1",0],["b","a1",1],["x1","x2",0],["cin","x2",1],["x1","a2",0],["cin","a2",1],["a1","or",0],["a2","or",1],["x2","sum",0],["or","carry",0]]) },
  { id:"digital-mux",title:"二选一选择器",description:"由选择线决定输出。",topicIds:["multiplexer-select-line"],
    goal:"用 s 切换两路输入",steps:["把 s 置为零","再翻转选择线","核对八组输入"],challenge:"交换 a、b 后会怎样？",
    starter:net([n("a","Input",7,15),n("b","Input",7,50),n("s","Input",7,85),n("inv","Not",27,68),n("l","And",46,24),
      n("r","And",46,77),n("or","Or",69,50),n("y","Output",90,50)],
      [["s","inv",0],["a","l",0],["inv","l",1],["s","r",0],["b","r",1],["l","or",0],["r","or",1],["or","y",0]]) },
  { id:"digital-demorgan",title:"德摩根等价电路",description:"用另一组门复现输出。",topicIds:["de-morgan-gates"],
    goal:"验证两种接法等价",steps:["先测当前电路","试着移动反相门","核对四组输入"],challenge:"用两个非门重接同一逻辑。",
    starter:net([n("a","Input",8,25),n("b","Input",8,75),n("both","And",39,50),n("inv","Not",65,50),n("y","Output",90,50)],
      [["a","both",0],["b","both",1],["both","inv",0],["inv","y",0]]) },
].map(task => ({ ...task, space:"circuits",runtime:"DigitalJS" }));
