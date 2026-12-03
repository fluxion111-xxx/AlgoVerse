import type { NativeCase } from "./nativeCaseLibrary";
import type { EventAction } from "../studios/events";
type Copy=[string,string];

export const capstoneClocks: {id:string;title:Copy;task:Copy;reason:Copy;actions:EventAction[];pair:number[];nodes:number;expected:string}[] = [
  {"id":"clock-cap-echo-check","title":["数据返回后原事件仍可并发","Feedback distinguishes late local work"],"task":["返回信息之前追加独立操作。","Append independent work before the echo arrives."],"reason":["回执之前的本地事件可能并发。","A sender's later local work can be concurrent with remote processing."],"actions":[["send",0,1],["deliver",1],["local",0],["send",1,0],["deliver",2]],"pair":[2,3],"nodes":3,"expected":"并发"},
  {"id":"clock-cap-long-detour","title":["逻辑时钟为何会一次跳多格","Lamport jumps across a multi-hop detour"],"task":["让已领先的进程发给落后节点。","Send a high scalar time through a relay to an idle process."],"reason":["接收取最大时刻再加一。","A receive takes the greater scalar value before incrementing."],"actions":[["local",0],["local",0],["local",0],["send",0,1],["deliver",1],["send",1,2],["deliver",2]],"pair":[3,6],"nodes":3,"expected":"先发生"},
  {"id":"clock-cap-partial-membership","title":["新增参与者仍有未知分量","A new participant has missing causal prefixes"],"task":["检查 D 首次收到跨组消息。","Replay the first delivery to D and look for a group that stays unknown."],"reason":["向量只含已观察的因果。","The timestamp describes only the causal history already observed."],"actions":[["send",0,1],["deliver",1],["local",2],["send",1,3],["deliver",2],["local",3]],"pair":[2,5],"nodes":4,"expected":"并发"},
  {"id":"clock-cap-stale-forward","title":["转发时携带中继自己的历史","Relays add new causal evidence"],"task":["两组先发各自消息。交付中继再比较。","Deliver a relay after two origins run independently."],"reason":["中继发出的不是原向量副本。","A fresh relay send carries the relay's own accumulated history."],"actions":[["send",0,1],["local",1],["deliver",1],["send",1,2],["local",2],["deliver",2]],"pair":[1,5],"nodes":3,"expected":"先发生"},
  {"id":"clock-cap-barrier-separate","title":["屏障之后的局部操作","Post-barrier work versus barrier completion"],"task":["协调者回执，只送到一个节点。","After a barrier, send the decision to just one participant."],"reason":["屏障完成不等于全部收到放行。","Barrier completion does not imply everyone received release."],"actions":[["send",0,2],["send",1,2],["deliver",1],["deliver",2],["send",2,0],["deliver",3],["local",1]],"pair":[5,6],"nodes":3,"expected":"并发"},
];
export const capstoneRaft = [
  {"id":"raft-cap-stop-suppress","title":["停机能否接受同任期心跳","A stopped follower ignores a heartbeat"],"task":["停机后送心跳。与恢复后对照。","Stop the follower and compare receipt after resetting and resuming."],"reason":["停机状态会跳过消息处理。","The stopped role skips receive processing."]},
  {"id":"raft-cap-higher-request","title":["高任期请求分两步改变节点","Higher-term AppendEntries changes a candidate's role"],"task":["给候选者送高任期追加。读角色。","Deliver a higher-term append to a candidate and inspect its state."],"reason":["先转为跟随者，再校验日志。","Term and role update before the log check."]},
  {"id":"raft-cap-heartbeat-no-truncate","title":["空心跳是否裁掉尾部","A heartbeat does not rewrite a matching prefix"],"task":["给有尾部的副本送空追加。","Send an empty append to a follower with a longer suffix."],"reason":["空批次没有冲突项。","An empty batch supplies no conflicting entry."]},
  {"id":"raft-cap-conflicting-rewrite","title":["冲突后缀的实际替换","Replacing a conflicting suffix"],"task":["给旧尾部追加新任期项。","Append a new-term entry over a conflicting suffix."],"reason":["只保留冲突点之前的内容。","The prefix preceding the conflict is retained."]},

  {"id":"raft-cap-vote-last-term","title":["日志任期优先于长度判票","Vote freshness prioritizes final term"],"task":["更短候选日志带较新任期。","Present a shorter candidate log with a newer final term."],"reason":["先比末项任期，再比长度。","Last-entry term has priority over log length."]},
];
export const capstoneEvents:NativeCase[]=[...capstoneClocks,...capstoneRaft].map(c=>({
  id:c.id, space:"events", level:"高级", title:c.title[0], english:c.title[1], description:c.task[0], englishDescription:c.task[1],
  topicIds:[c.id.startsWith("raft")?"raft-current-term-commit":"happens-before-causal-order"],
  runtime:c.id.startsWith("raft")?"RaftScope · 仿真":"逻辑与向量时钟 · 教学仿真",
  ...(c.id.startsWith("raft")?{path:"events/index.html?activity=course-"+c.id.slice(5)}:{view:"clocks" as const}),
  steps:[c.task[0],"改变投递条件。重测你的猜想。",c.reason[0]],
  stepsEn:[c.task[1],"Change a delivery condition and retest your prediction.",c.reason[1]],
}));
