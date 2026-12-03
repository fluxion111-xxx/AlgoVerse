import type {NativeCase} from "./nativeCaseLibrary";
const explanations: Record<string, readonly [string, string]> = {
  "mean-tail": ["平均等待与最慢首响可分歧。","Short jobs reduce average waiting while the last job waits for its first service."],
  "remaining": ["抢占按剩余时长做决定。","SRTF reassesses remaining service at arrivals; a nonpreemptive job keeps the CPU until completion."],
  "last-slice": ["提前完成即交还处理器。","A completed job immediately releases its unused quantum."],
  "interarrival": ["首响快也可能很晚完工。","Starting immediately does not protect a long job from repeated interruptions."],
  "equal-class": ["同级就绪者按到达次序运行。","Tied priorities follow ready order here, while SJF compares bursts."],
  "deadline": ["截止余量等于截止减完工。","Negative slack means the measured completion missed the stated deadline."],
  "penalty": ["同样的等待更拖累短任务。","Equal waiting imposes a larger normalized penalty on a shorter burst."],
  "hierarchy": ["队列优先级会拉开首响。","Class priority can delay background jobs even with equal bursts."],
  "conservation": ["总忙时守恒，等待可变。","Policy redistributes waiting while total service stays fixed."],
};
export const secondCpuData=[
  ["cpu-r2-mean-tail","平均等待与最慢首响","Mean waiting versus worst first response","比较 SJF 和轮转。分别找平均等待最低和最慢首响最小的策略。","Compare SJF with RR using both mean wait and maximum first response.","rr"],
  ["cpu-r2-remaining","剩余长度与原始长度的分歧","Remaining work versus original burst","跟踪两次新到达。比较抢占调度与短作业优先何时重新决策。","Trace both arrivals and compare when remaining-time and nonpreemptive schedules reconsider the CPU.","sjf"],
  ["cpu-r2-last-slice","尾时间片不必用满","Returning unused quantum","将量子从 2 改成 4。找到提前结束的末片，核对下一任务起点。","Change quantum from two to four and inspect immediate handoff after a short final slice.","fcfs"],
  ["cpu-r2-interarrival","短任务串中的长任务完工界","Completion of a long job under arrivals","沿每次短作业到达跟踪长任务。区分首次响应与最终完成。","Trace a running long job across a stream of arrivals. Compare its response and completion.","rr"],
  ["cpu-r2-equal-class","同优先级的队内次序","Tie breaking within a priority class","观察优先级相同的一组等待者。改用 SJF 核对到达序和服务序。","Compare arrival-order ties against shortest-job order within the waiting group.","sjf"],
  ["cpu-r2-deadline","从甘特图核对截止时间","Checking a deadline from measured completion","为 P3 设观察截止 5。读完成时刻并计算余量。再切换轮转。","Check P3 against a deadline of five, calculating slack from completion under each policy.","rr"],
  ["cpu-r2-penalty","短任务的归一化周转","Turnaround normalized by burst","用周转时间除以执行时长。找出减速倍数最大的任务。","Divide turnaround by burst and locate the largest slowdown under two policies.","sjf"],
  ["cpu-r2-hierarchy","前后台同负载的公平性","Fairness across foreground and background","给三项任务相同时长。比较首次响应差距和队列划分的影响。","Use equal-length jobs to isolate queue class effects on first response.","rr"],
  ["cpu-r2-conservation","总忙时守恒与等待再分配","CPU service conservation across policies","逐段累加每项忙时。切换策略，核对总服务量与等待分布。","Sum execution per job and compare conserved CPU service against changed waits.","sjf"],
] as const;
export const secondCpu:NativeCase[]=secondCpuData.map(([id,title,english,description,englishDescription])=>({id,space:"systems",title,english,description,englishDescription,level:"高级",runtime:"CPU Scheduler",topicIds:["cpu-turnaround-response"],path:"systems/index.html?lesson="+id.slice(4),steps:[description,"逐进程核对甘特图。",explanations[id.slice(7)][0]],stepsEn:[englishDescription,"Check per-process metrics against the Gantt intervals.",explanations[id.slice(7)][1]],reference:"/professional/systems/index.html"}));
