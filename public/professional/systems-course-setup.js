(() => {
  const lesson = new URLSearchParams(location.search).get("lesson");
  const examples = {
    "r2-mean-tail": { algorithm:"sjf", workload:[[0,10,2,0],[0,1,2,0],[0,3,2,0],[0,2,2,0]] },
    "r2-remaining": { algorithm:"srtf", workload:[[0,8,2,0],[3,2,2,0],[4,6,2,0],[7,1,2,0]] },
    "r2-last-slice": { algorithm:"rr", workload:[[0,3,2,0],[0,5,2,0],[1,1,2,0]] },
    "r2-interarrival": { algorithm:"srtf", workload:[[0,12,2,0],[1,2,2,0],[3,2,2,0],[5,2,2,0],[7,2,2,0],[9,2,2,0]] },
    "r2-equal-class": { algorithm:"priority", workload:[[0,3,1,0],[1,7,2,0],[2,1,2,0],[3,2,2,0]] },
    "r2-deadline": { algorithm:"priority", workload:[[0,7,3,0],[0,2,1,0],[1,2,1,0],[2,1,1,0]] },
    "r2-penalty": { algorithm:"fcfs", workload:[[0,6,2,0],[0,1,2,0],[0,3,2,0],[0,2,2,0]] },
    "r2-hierarchy": { algorithm:"mlq", workload:[[0,5,1,1],[0,5,1,0],[0,5,1,0]] },
    "r2-conservation": { algorithm:"rr", workload:[[0,6,2,0],[1,3,2,0],[2,1,2,0],[3,4,2,0]] },
    "priority-starvation": { algorithm:"priority", workload:[[0,3,1,0],[0,5,9,1],[2,3,1,0],[5,3,1,0],[8,3,1,0]] },
    "foreground-arrival": { algorithm:"mlq", workload:[[0,9,1,1],[2,4,1,0],[3,3,1,0]] },
    "convoy": { algorithm:"fcfs", workload:[[0,10,2,0],[1,2,2,0],[2,1,2,0],[3,2,2,0]] },
    "idle-gaps": { algorithm:"sjf", workload:[[1,2,2,0],[6,1,1,0],[11,2,1,1]] },
    "priority-blocking": { algorithm:"priority", workload:[[0,9,8,1],[2,1,1,0],[3,4,2,0],[5,2,1,0]] },
    "arrival-boundary": { algorithm:"rr", workload:[[0,6,2,0],[0,4,1,0],[2,2,2,0]] },
  };
  const isFinal = lesson?.startsWith("final-") && typeof finalSchedules !== "undefined";
  const isCapstone = lesson?.startsWith("cap-") && typeof capstoneSchedules !== "undefined";
  const example = isFinal ? finalSchedules[lesson] : isCapstone ? capstoneSchedules[lesson] : examples[lesson];
  if (isFinal && example) {
    const key = example.algorithm;
    const [label,name,zh,en] = finalPolicyInfo[key];
    ALGORITHMS.push({key,label,name,desc:window.avLanguage==="zh"?zh:en,needsQuantum:["mlfq","boost"].includes(key),fn:(jobs,q)=>scheduleCourseJobs(jobs,q,key)});
  }
  if (isCapstone && example) {
    const key=example.algorithm;
    const [label,name,zh,en]=capstonePolicyInfo[key];
    ALGORITHMS.push({key,label,name,desc:window.avLanguage==="zh"?zh:en,needsQuantum:["switch","weighted","duty"].includes(key),fn:(jobs,q)=>scheduleCapstoneJobs(jobs,q,key)});
  }
  if (!example || typeof runSimulation !== "function") return;
  processes = example.workload.map(([arrival,burst,priority,queue],index)=>({
    id:index+1,name:"P"+(index+1),arrival,burst,priority,queue,
  }));
  nextId = processes.length+1;
  activeAlgoKey = example.algorithm;
  renderProcessTable();
  renderTabs();
  updateAlgoDesc();
  runSimulation();
  document.body.dataset.scheduleLesson=lesson;
})();
