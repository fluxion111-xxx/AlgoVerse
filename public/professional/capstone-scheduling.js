// Course-only policies. Keep the existing editor, Gantt plot and metrics.
const capstoneSchedules = {
  "cap-lifo": {
    "algorithm": "lcfs",
    "workload": [
      [
        0,
        6,
        1,
        0
      ],
      [
        1,
        4,
        1,
        0
      ],
      [
        2,
        2,
        1,
        0
      ]
    ]
  },
  "cap-beacon": {
    "algorithm": "cyclic",
    "workload": [
      [
        0,
        9,
        1,
        0
      ],
      [
        5,
        3,
        2,
        0
      ],
      [
        0,
        4,
        3,
        0
      ]
    ]
  },
  "cap-slowdown": {
    "algorithm": "lrtf",
    "workload": [
      [
        0,
        8,
        1,
        0
      ],
      [
        1,
        4,
        1,
        0
      ],
      [
        2,
        2,
        1,
        0
      ]
    ]
  },
  "cap-setup": {
    "algorithm": "switch",
    "workload": [
      [
        0,
        5,
        1,
        0
      ],
      [
        0,
        5,
        1,
        0
      ],
      [
        2,
        3,
        1,
        0
      ]
    ]
  },
  "cap-barrier": {
    "algorithm": "reserved",
    "workload": [
      [
        0,
        5,
        1,
        0
      ],
      [
        2,
        5,
        2,
        0
      ],
      [
        0,
        3,
        3,
        0
      ]
    ]
  },
  "cap-short-age": {
    "algorithm": "age-rem",
    "workload": [
      [
        0,
        9,
        1,
        0
      ],
      [
        1,
        3,
        1,
        0
      ],
      [
        2,
        3,
        1,
        0
      ],
      [
        3,
        2,
        1,
        0
      ]
    ]
  },
  "cap-two-bands": {
    "algorithm": "weighted",
    "workload": [
      [
        0,
        8,
        1,
        0
      ],
      [
        0,
        9,
        2,
        0
      ],
      [
        0,
        4,
        1,
        0
      ]
    ]
  },
  "cap-profit": {
    "algorithm": "density",
    "workload": [
      [
        0,
        6,
        5,
        0
      ],
      [
        0,
        4,
        5,
        0
      ],
      [
        0,
        3,
        2,
        0
      ]
    ]
  },
  "cap-slow-start": {
    "algorithm": "overdue",
    "workload": [
      [
        0,
        8,
        1,
        0
      ],
      [
        0,
        4,
        1,
        0
      ],
      [
        1,
        5,
        1,
        0
      ],
      [
        4,
        3,
        1,
        0
      ]
    ]
  },
  "cap-energy-window": {
    "algorithm": "duty",
    "workload": [
      [
        0,
        7,
        1,
        0
      ],
      [
        1,
        6,
        1,
        0
      ],
      [
        3,
        3,
        1,
        0
      ]
    ]
  },
  "cap-max-wait": {
    "algorithm": "wait-max",
    "workload": [
      [
        0,
        8,
        1,
        0
      ],
      [
        0,
        4,
        1,
        0
      ],
      [
        3,
        4,
        1,
        0
      ]
    ]
  }
};
const capstonePolicyInfo = {
  "lcfs": [
    "LCFS",
    "Last come, first served",
    "优先级栏沿用原值。",
    "A running job completes before another is chosen."
  ],
  "cyclic": [
    "CYCLIC",
    "Cyclic slots with borrowing",
    "按编号轮换槽位。空槽允许借用。",
    "Each modulo-three slot belongs to one priority class, with work-conserving borrowing."
  ],
  "lrtf": [
    "LRTF",
    "Longest remaining time",
    "每拍选择余量最大的任务。",
    "Re-rank by remaining workload at each tick."
  ],
  "switch": [
    "RR + SW",
    "Round robin with switching cost",
    "切换不同任务耗一刻。",
    "A handoff between distinct ready jobs costs one tick."
  ],
  "reserved": [
    "RESERVED",
    "Nonborrowable cyclic slots",
    "空出的保留槽空转。",
    "Only the matching class can run in each modulo-three slot."
  ],
  "age-rem": [
    "AGING-SRT",
    "Aging a remaining-time score",
    "等待抵扣剩余量。",
    "Subtract half the accumulated wait from remaining service."
  ],
  "weighted": [
    "WRR",
    "Weighted round robin",
    "票额乘量子。",
    "Each turn allows a number of ticks equal to priority times the base quantum."
  ],
  "density": [
    "DENSITY",
    "Ready-job reward density",
    "比较价值除以服务量。",
    "Priority stores the reward; a dispatched job is nonpreemptive."
  ],
  "overdue": [
    "WAIT CAP",
    "Nonpreemptive waiting threshold",
    "等满四刻后优先。",
    "Waiters aged four ticks outrank more recent jobs at the next dispatch."
  ],
  "duty": [
    "DUTY",
    "Periodic service window",
    "每 2Q 刻只工作前 Q 刻。",
    "Only the first Q ticks of each 2Q cycle can serve work."
  ],
  "wait-max": [
    "WAIT MAX",
    "Highest cumulative wait",
    "每刻服务净等待最长者。",
    "Choose the largest cumulative ready wait at each tick."
  ]
};

function scheduleCapstoneJobs(jobs, quantum, policy) {
  if (!jobs.length || jobs.length>128 || jobs.reduce((sum,p)=>sum+p.burst,0)>50000 ||
      jobs.some(p=>![p.arrival,p.burst,p.priority].every(Number.isSafeInteger) || p.arrival<0 || p.arrival>500000 || p.burst<1 || p.priority<1) ||
      !Number.isSafeInteger(quantum) || quantum<1 || quantum>50000)
    throw Error("Use up to 128 jobs, 50,000 service ticks and a release time at most 500,000.");
  const remaining=jobs.map(p=>p.burst), first=jobs.map(()=>-1), end=jobs.map(()=>-1);
  let time=0, previous=-1, running=-1, slice=0, queued=[], announced=new Set();
  const segments=[];
  function append(i,next) {
    const pid=jobs[i]?.id??null, name=jobs[i]?.name??"IDLE";
    const last=segments.at(-1);
    if(last?.pid===pid)last.end=next;
    else segments.push({start:time,end:next,pid,name});
    time=next;
  }
  const wait=i=>time-jobs[i].arrival-jobs[i].burst+remaining[i];
  function rank(i){
    const job=jobs[i];
    switch(policy){
      case "lcfs": return -job.arrival;
      case "lrtf": return -remaining[i];
      case "age-rem": return remaining[i]-Math.floor(wait(i)/2);
      case "density": return -job.priority/job.burst;
      case "overdue": return wait(i)>=4?-wait(i):0;
      case "wait-max": return -wait(i);
      default: return job.arrival;
    }
  }
  while(remaining.some(Boolean)){
    const ready=jobs.map((p,i)=>p.arrival<=time&&remaining[i]>0?i:-1).filter(i=>i>=0);
    if(!ready.length){append(-1,Math.min(...jobs.map((p,i)=>remaining[i]?p.arrival:Infinity)));previous=-1;continue;}
    const order=(a,b)=>rank(a)-rank(b)||jobs[a].arrival-jobs[b].arrival||a-b;
    let chosen=ready.sort(order)[0];
    if(policy==="reserved"||policy==="cyclic"){
      const reserved=ready.find(i=>(jobs[i].priority-1)%3===time%3);
      chosen=reserved??(policy==="cyclic"?chosen:-1);
    }
    if(policy==="duty"&&time%(2*quantum)>=quantum)chosen=-1;
    if(["lcfs","density","overdue"].includes(policy)&&remaining[running]>0)chosen=running;
    if(policy==="switch"||policy==="weighted"){
      for(const i of ready)if(!announced.has(i)){announced.add(i);queued.push(i);}
      if(remaining[running]&&slice===0)queued.push(running);
      if(!remaining[running]||slice===0){
        running=queued.shift();
        slice=quantum*(policy==="weighted"?Math.min(jobs[running].priority,50000):1);
        if(policy==="switch"&&previous>=0&&running!==previous){append(-1,time+1);previous=-1;continue;}
      }
      chosen=running;
      slice--;
    }
    if(chosen<0){append(-1,time+1);continue;}
    running=previous=chosen;
    if(first[chosen]===-1)first[chosen]=time;
    append(chosen,time+1);
    if(--remaining[chosen]===0)end[chosen]=time;
  }
  return {segments,...buildStats(jobs,end,first)};
}
