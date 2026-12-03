import type { NativeCase } from "./nativeCaseLibrary";
export const capstoneCpu = [
  ["lifo","堆栈调度让早到任务后移","Last-in dispatch delays earlier waiters","在占用期间加入近期任务。","Introduce a newer waiter during an occupied interval.","后到者在下次派发时优先。","Last-in dispatch chooses the newest ready job when the CPU frees.","lcfs",[[0,6,1,0],[1,4,1,0],[2,2,1,0]],1,"arrival",4],
  ["beacon","周期调度与空槽借用","Cyclic reservations versus borrowing","让前台在自己的槽位缺席。","Leave a reserved slot empty and test when others can borrow it.","保留周期决定借用位置。","The cyclic reservation determines where service can be borrowed.","cyclic",[[0,9,1,0],[5,3,2,0],[0,4,3,0]],1,"arrival",2],
  ["slowdown","剩余时间策略与长尾","Bias toward the longest remaining job","对比两次时长交叉。","Change when two jobs' remaining durations cross.","最长剩余每拍重排。","The longest-remaining rule re-ranks ready work each tick.","lrtf",[[0,8,1,0],[1,4,1,0],[2,2,1,0]],1,"burst",7],
  ["setup","切换开销吃掉时间片收益","Dispatch overhead under short quanta","扩大时间片，数切换空槽。","Increase quantum and count slots spent switching.","切换消耗时间，仍无作业服务。","A context switch consumes time without serving a job.","switch",[[0,5,1,0],[0,5,1,0],[2,3,1,0]],0,"quantum",4],
  ["barrier","固定帧内的保留带宽","Fixed service windows and waiting gaps","移动后台进程到达相位。","Shift a job's arrival relative to its fixed service window.","保留槽以全局时钟对齐。","Reserved windows align to the global clock.","reserved",[[0,5,1,0],[2,5,2,0],[0,3,3,0]],1,"arrival",5],
  ["short-age","等待抵扣剩余时长","Aging a remaining-time score","延长短任务。观察长任务抢回。","Lengthen a short task and observe service returning to the waiting job.","等待降低有效剩余分。","Cumulative wait reduces the remaining-time score.","age-rem",[[0,9,1,0],[1,3,1,0],[2,3,1,0],[3,2,1,0]],1,"burst",6],
  ["two-bands","轮转的加权服务槽","Weighted round-robin allotments","增大票额。对比连续服务长度。","Raise a ticket weight and compare consecutive CPU service.","票额乘基础时间片。","Ticket weight multiplies the base quantum.","weighted",[[0,8,1,0],[0,9,2,0],[0,4,1,0]],0,"priority",3],
  ["profit","同截止预算的价值排序","Value density within ready work","提高任务价值。比较先排哪项。","Raise a task's value and compare which ready job starts first.","每单位服务价值影响顺序。","Reward per required service determines the opening rank.","density",[[0,6,5,0],[0,4,5,0],[0,3,2,0]],0,"priority",12],
  ["slow-start","逾期等待者的下一次派发","Compensating a long denied job","提前释放 P4。追踪等待补偿。","Release one job earlier and inspect starvation protection.","等待超过时限即优先。","An overdue waiter moves ahead of recently ready jobs.","overdue",[[0,8,1,0],[0,4,1,0],[1,5,1,0],[4,3,1,0]],3,"arrival",0],
  ["energy-window","按时段允许后台继续","Periodic background throttling","扩大可工作窗口。读空闲刻。","Widen a service window and count idle ticks.","配额耗尽要等下一周期。","A consumed duty window stays idle until the next cycle.","duty",[[0,7,1,0],[1,6,1,0],[3,3,1,0]],0,"quantum",4],
  ["max-wait","优先消除累计等待峰值","Serving the longest accumulated waiter","改变任务的起跑差。","Change release offsets and inspect when waiting leaders exchange.","该策略比较净等待而非年龄。","Ranking uses elapsed wait with past service removed.","wait-max",[[0,8,1,0],[0,4,1,0],[3,4,1,0]],2,"arrival",1],
] as const;
export const capstoneSystemCourses:NativeCase[]=capstoneCpu.map(([key,title,english,description,englishDescription,rule,ruleEn])=>({
  id:"cpu-cap-"+key, space:"systems", level:"高级", title, english, description, englishDescription,
  topicIds:["cpu-turnaround-response"], path:"systems/index.html?lesson=cap-"+key,
  runtime:"CPU Scheduler · 教学仿真", steps:[description,"先定一个假设。用甘特图核对。",rule],
  stepsEn:[englishDescription,"Choose a hypothesis and use the Gantt chart to verify it.",ruleEn]
}));
