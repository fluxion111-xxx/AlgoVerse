import type { StudioTask } from "./types";

export const eventTasks: StudioTask[] = [
  {
    id: "message-lamport",
    space: "events",
    runtime: "离散事件模拟",
    title: "手动投递与逻辑时钟",
    description: "选择投递顺序，观察三个进程的时间戳。",
    topicIds: ["lamport-clock-receive", "happens-before-causal-order"],
    goal: "收信时，哪个时钟先加一？",
    starter: '[["local",0],["send",0,1],["local",1]]',
    steps: ["打开初始时序，查看待投递消息。", "先执行一次本地事件，再投递。", "交换顺序，比较接收时间戳。"],
    challenge: "让发送方时钟明显领先，再投递消息。",
  },
  {
    id: "message-concurrency",
    space: "events",
    runtime: "离散事件模拟",
    title: "从向量时钟判断并发",
    description: "交换消息，检查两次事件是否存在因果关系。",
    topicIds: ["happens-before-causal-order"],
    goal: "通过逐分量比较区分先发生与并发。",
    starter: '[["local",0],["local",2],["send",0,1],["deliver",1]]',
    steps: ["比较 A、C 的首个事件。", "让 C 发送消息给 A，然后投递。", "比较 C 的发送与 A 的接收。"],
    challenge: "找出时间戳不同的并发事件。",
  },
];
