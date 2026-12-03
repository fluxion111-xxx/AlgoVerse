(() => {
  const lesson = new URLSearchParams(location.search).get("lesson");
  const examples = {
    "priority-starvation": { algorithm:"priority", workload:[[0,3,1,0],[0,5,9,1],[2,3,1,0],[5,3,1,0],[8,3,1,0]] },
    "foreground-arrival": { algorithm:"mlq", workload:[[0,9,1,1],[2,4,1,0],[3,3,1,0]] },
    "convoy": { algorithm:"fcfs", workload:[[0,10,2,0],[1,2,2,0],[2,1,2,0],[3,2,2,0]] },
    "idle-gaps": { algorithm:"sjf", workload:[[1,2,2,0],[6,1,1,0],[11,2,1,1]] },
    "priority-blocking": { algorithm:"priority", workload:[[0,9,8,1],[2,1,1,0],[3,4,2,0],[5,2,1,0]] },
    "arrival-boundary": { algorithm:"rr", workload:[[0,6,2,0],[0,4,1,0],[2,2,2,0]] },
  };
  const example = examples[lesson];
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
})();
