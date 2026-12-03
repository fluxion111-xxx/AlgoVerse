(() => {
  const params = new URLSearchParams(location.search);
  const activity = params.get("activity");
  if (!["leader-failover", "quorum-commit", "conflict-recovery"].includes(activity)) return;
  const conflict = activity === "conflict-recovery";
  const pausedCount = conflict ? 4 : 3;
  const panel = document.getElementById("raft-case");
  let language = params.get("avlang") === "en" ? "en" : "zh";
  const copy = {
    en: { election: "Stop the elected leader. Compare the next leader and term on the canvas.", quorum: "Watch the difference between appending a log entry and committing it with a majority.",
      conflict:"Append an uncommitted entry, elect a new leader, then compare the log terms after recovery.",
      stop: "Stop leader", lose: conflict ? "Stop four followers" : "Stop three followers", resume: "Resume stopped nodes", request: "Send client request", term: "term", log: "log", commit: "committed", follower: "follower", candidate: "candidate", leader: "leader", stopped: "stopped",
      elect:"Elect without the old leader", rejoin:"Reconnect the old leader", tail:"last term" },
    zh: { election: "暂停领导者。观察画布上谁接任，以及任期如何变化。", quorum: "观察何时只追加了日志，何时多数副本确认后推进了提交位置。",
      conflict:"先留下未提交日志。换任后，对比恢复前后的日志任期。",
      stop: "暂停领导者", lose: conflict ? "暂停四个跟随者" : "暂停三个跟随者", resume: "恢复停机节点", request: "发送客户端请求", term: "任期", log: "日志", commit: "已提交", follower: "跟随者", candidate: "候选人", leader: "领导者", stopped: "已停机",
      elect:"隔离旧领导并重新选举", rejoin:"让旧领导重新加入", tail:"末条日志任期" },
  };
  const actions = activity === "leader-failover" ? ["stop", "resume"] : conflict ? ["lose","request","elect","rejoin"] : ["request", "lose", "resume"];
  const buttons = new Map();
  const nodes = panel.querySelector("[data-raft-nodes]");
  const hint = panel.querySelector("[data-raft-hint]");
  function inspect() {
    const model = window.state?.current;
    if (!model) return;
    const leader = model.servers.filter(node => node.state === "leader").sort((one, two) => two.term - one.term)[0];
    const followers = model.servers.filter(node => node.state === "follower");
    const stopped = model.servers.filter(node => node.state === "stopped");
    return {model, leader, followers, stopped};
  }
  function run(action) {
    const current = inspect();
    if (!current || !available(action,current)) return;
    const {model, leader, followers, stopped} = current;
    state.fork();
    if (action === "request") raft.clientRequest(model, leader);
    if (action === "stop") raft.stop(model, leader);
    if (action === "lose") followers.slice(0, pausedCount).forEach(node => raft.stop(model, node));
    if (action === "resume") stopped.forEach(node => raft.resume(model, node));
    if (action === "elect") {
      raft.stop(model, leader);
      for (const message of model.messages) {
        if (message.from === leader.id || message.to === leader.id) raft.drop(model,message);
      }
      stopped.forEach(node => raft.resume(model,node));
      raft.spreadTimers(model);
    }
    if (action === "rejoin") raft.resume(model, stopped[0]);
    state.save();
    render.update();
    refresh();
  }
  function available(action, {leader,followers,stopped}) {
    if (action === "resume") return stopped.length > 0;
    if (!leader) return false;
    if (action === "lose") return followers.length >= pausedCount;
    if (action === "elect") return stopped.length === pausedCount && leader.log.length > leader.commitIndex;
    if (action === "rejoin") return stopped.length === 1 && stopped[0].log.length > stopped[0].commitIndex
      && leader.commitIndex > stopped[0].commitIndex && leader.log[leader.commitIndex-1]?.term === leader.term;
    if (action === "request" && conflict) return stopped.length === pausedCount || stopped.length === 1;
    return true;
  }
  for (const action of actions) {
    const button = document.createElement("button");
    button.type = "button"; button.dataset.raftAction = action; button.disabled = true;
    button.addEventListener("click", () => run(action));
    panel.querySelector("[data-raft-actions]").append(button);
    buttons.set(action, button);
  }
  function refresh() {
    if (document.hidden) return;
    const current = inspect();
    if (!current) return;
    const {model} = current;
    const text = copy[language];
    const instruction = activity === "leader-failover" ? text.election : conflict ? text.conflict : text.quorum;
    if (hint.textContent !== instruction) hint.textContent = instruction;
    for (const [action, button] of buttons) {
      if (button.textContent !== text[action]) button.textContent = text[action];
      button.disabled = !available(action,current);
    }
    for (const node of model.servers) {
      let line = nodes.querySelector(`[data-server="${node.id}"]`);
      if (!line) { line = document.createElement("span"); line.dataset.server = node.id; nodes.append(line); }
      const tail = conflict ? ` · ${text.tail} ${node.log.at(-1)?.term ?? "–"}` : "";
      const value = `S${node.id} · ${text[node.state]} · ${text.term} ${node.term} · ${text.log} ${node.log.length} · ${text.commit} ${node.commitIndex}${tail}`;
      if (line.textContent !== value) line.textContent = value;
    }
    panel.hidden = false;
  }
  window.addEventListener("av-language", event => { language = event.detail === "en" ? "en" : "zh"; refresh(); });
  const timer = setInterval(refresh, 200);
  window.addEventListener("pagehide", () => clearInterval(timer), {once:true});
  refresh();
})();
