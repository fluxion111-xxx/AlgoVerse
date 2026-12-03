// Course-only policies. The bundled CPU Scheduler draws the Gantt chart and computes all metrics.
function scheduleCourseJobs(jobs, quantum, key) {
  const total = jobs.reduce((sum, job) => sum + job.burst, 0);
  if (!jobs.length || total > 50000 || jobs.length > 128 || jobs.some(p => ![p.arrival,p.burst,p.priority].every(Number.isSafeInteger) || p.arrival<0 || p.burst<1 || p.priority<1)) throw Error("Use 1–128 integer jobs and at most 50,000 service ticks.");
  const readyState = jobs.map((job,index)=>({index,job,left:job.burst,level:0,budget:0,order:index,pass:0,joined:false}));
  const first=jobs.map(()=>-1), end=jobs.map(()=>-1), segments=[];
  let time=0, order=jobs.length, last, virtualTime=0;
  function record(pid,name,to) {
    const tail=segments.at(-1);
    if(tail?.pid===pid) tail.end=to;
    else segments.push({pid,name,start:time,end:to});
    time=to;
  }
  function ranking(p) {
    const served=p.job.burst-p.left, wait=time-p.job.arrival-served;
    switch(key){
      case "edf": return p.job.arrival+p.job.priority;
      case "llf": return p.job.arrival+p.job.priority-time-p.left;
      case "hrrn": return -(wait+p.job.burst)/p.job.burst;
      case "stride": return p.pass;
      case "aging": return p.job.priority-Math.floor(wait/2);
      default: return p.level;
    }
  }
  while(readyState.some(p=>p.left)) {
    const ready=readyState.filter(p=>p.left && p.job.arrival<=time);
    if(!ready.length){record(null,"IDLE",Math.min(...readyState.filter(p=>p.left).map(p=>p.job.arrival)));last=undefined;continue;}
    for(const p of ready) if(!p.joined){p.joined=true;p.pass=virtualTime;p.order=order++;}
    if(key==="boost" && time && time%(4*quantum)===0){
      ready.sort((a,b)=>a.order-b.order);
      for(const p of ready){p.level=0;p.budget=0;p.order=order++;}
    }
    const feedback=key==="mlfq" || key==="boost";
    ready.sort((a,b)=>ranking(a)-ranking(b) || (feedback?a.order-b.order:a.job.arrival-b.job.arrival) || a.index-b.index);
    const p=key==="hrrn" && last?.left?last:ready[0];
    if(first[p.index]<0) first[p.index]=time;
    record(p.job.id,p.job.name,time+1);p.left--;
    if(!p.left)end[p.index]=time;
    if(feedback && ++p.budget===quantum*(2**p.level)){p.level=Math.min(2,p.level+1);p.budget=0;p.order=order++;}
    if(key==="stride"){p.pass+=1/p.job.priority;const live=ready.filter(r=>r.left);virtualTime=live.length?Math.min(...live.map(r=>r.pass)):p.pass;}
    last=p;
  }
  return {segments,...buildStats(jobs,end,first)};
}

const finalSchedules = {
  "final-deadline-order": {"algorithm":"edf","workload":[[0,5,6,0],[0,2,10,0],[0,1,12,0]]},
  "final-deadline-arrival": {"algorithm":"edf","workload":[[0,9,12,0],[4,3,6,0],[5,2,9,0]]},
  "final-demand": {"algorithm":"edf","workload":[[0,3,5,0],[0,3,5,0],[0,1,8,0]]},
  "final-deadline-tie": {"algorithm":"edf","workload":[[0,6,9,0],[2,2,7,0],[3,2,12,0]]},
  "final-laxity": {"algorithm":"llf","workload":[[0,2,9,0],[0,6,9,0],[0,1,12,0]]},
  "final-slack-cross": {"algorithm":"llf","workload":[[0,6,10,0],[0,4,10,0]]},
  "final-tardy": {"algorithm":"llf","workload":[[0,6,3,0],[1,3,6,0],[2,2,8,0]]},
  "final-ratio": {"algorithm":"hrrn","workload":[[0,6,1,0],[1,5,1,0],[5,2,1,0]]},
  "final-ratio-tie": {"algorithm":"hrrn","workload":[[0,6,1,0],[2,4,1,0],[4,2,1,0]]},
  "final-ratio-lock": {"algorithm":"hrrn","workload":[[0,7,1,0],[1,2,1,0],[2,1,1,0]]},
  "final-demotion": {"algorithm":"mlfq","workload":[[0,7,1,0],[1,2,1,0],[3,1,1,0]]},
  "final-carry-budget": {"algorithm":"mlfq","workload":[[0,11,1,0],[4,2,1,0],[7,3,1,0]]},
  "final-feedback-order": {"algorithm":"mlfq","workload":[[0,5,1,0],[0,5,1,0],[1,4,1,0],[3,1,1,0]]},
  "final-boost": {"algorithm":"boost","workload":[[0,22,1,0],[3,6,1,0],[5,5,1,0],[7,4,1,0],[9,4,1,0]]},
  "final-feedback-tail": {"algorithm":"mlfq","workload":[[0,19,1,0],[0,18,1,0],[0,17,1,0]]},
  "final-tickets": {"algorithm":"stride","workload":[[0,12,1,0],[0,12,3,0],[0,12,2,0]]},
  "final-virtual": {"algorithm":"stride","workload":[[0,14,2,0],[0,14,2,0],[6,5,1,0]]},
  "final-redistribute": {"algorithm":"stride","workload":[[0,10,1,0],[0,2,4,0],[0,10,2,0]]},
  "final-aging-threshold": {"algorithm":"aging","workload":[[0,9,4,0],[0,7,1,0],[2,3,2,0]]},
  "final-aging-credit": {"algorithm":"aging","workload":[[0,8,3,0],[0,9,2,0],[3,5,1,0]]}
};
const finalPolicyInfo = {"edf":["EDF","Earliest deadline first","优先级栏填写相对截止。绝对截止等于到达加该值。","Use Priority for relative deadline. Absolute deadline equals release plus that value."],"llf":["LLF","Least laxity first","优先级栏填写相对截止。每刻比较剩余松弛。","Use Priority for relative deadline. Recompute slack each tick."],"hrrn":["HRRN","Highest response ratio next","就绪时计算响应比。选中后执行到完成。","Compare (waiting + burst) / burst at each dispatch; the selected job runs to completion."],"mlfq":["MLFQ","Three-level feedback queues","三级配额为 Q、2Q、4Q。用尽降级，末级轮转。","Use allotments Q, 2Q and 4Q. Exhaustion demotes; the last level rotates."],"boost":["MLFQ + boost","Feedback with a global boost","每 4Q 刻统一提升。提升后重置配额。","Every 4Q ticks, boost all ready jobs and reset their budgets."],"stride":["Stride","Stride scheduling","优先级栏填写票数。每刻按票数倒数增加虚拟进度。","Use Priority for tickets. Each service tick advances pass by the reciprocal of the ticket count."],"aging":["Aging","Priority with waiting-time aging","优先级每等待两刻减一。数值越小越先运行。","Effective priority is base minus floor(cumulative wait / 2). Lower wins."]};
