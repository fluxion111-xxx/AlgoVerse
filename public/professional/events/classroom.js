(() => {
  const params = new URLSearchParams(location.search);
  const activity = params.get("activity");
  if (!["leader-failover", "quorum-commit"].includes(activity)) return;
  const panel = document.getElementById("raft-case");
  let language = params.get("avlang") === "en" ? "en" : "zh";
  const copy = {
    en: { election: "Stop the elected leader. Compare the next leader and term on the canvas.", quorum: "Watch the difference between appending a log entry and committing it with a majority.",
      stop: "Stop leader", lose: "Stop three followers", resume: "Resume stopped nodes", request: "Send client request", term: "term", log: "log", commit: "committed", follower: "follower", candidate: "candidate", leader: "leader", stopped: "stopped" },
    zh: { election: "暂停领导者。观察画布上谁接任，以及任期如何变化。", quorum: "观察何时只追加了日志，何时多数副本确认后推进了提交位置。",
      stop: "暂停领导者", lose: "暂停三个跟随者", resume: "恢复停机节点", request: "发送客户端请求", term: "任期", log: "日志", commit: "已提交", follower: "跟随者", candidate: "候选人", leader: "领导者", stopped: "已停机" },
  };
  const actions = activity === "leader-failover" ? ["stop", "resume"] : ["request", "lose", "resume"];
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
    if (!current) return;
    const {model, leader, followers, stopped} = current;
    if (action === "resume" ? !stopped.length : !leader || (action === "lose" && followers.length < 3)) return;
    state.fork();
    if (action === "request") raft.clientRequest(model, leader);
    if (action === "stop") raft.stop(model, leader);
    if (action === "lose") followers.slice(0, 3).forEach(node => raft.stop(model, node));
    if (action === "resume") stopped.forEach(node => raft.resume(model, node));
    state.save();
    render.update();
    refresh();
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
    const {model, leader, stopped, followers} = current;
    const text = copy[language];
    const instruction = activity === "leader-failover" ? text.election : text.quorum;
    if (hint.textContent !== instruction) hint.textContent = instruction;
    for (const [action, button] of buttons) {
      if (button.textContent !== text[action]) button.textContent = text[action];
      button.disabled = action === "resume" ? !stopped.length : !leader || (action === "lose" && followers.length < 3);
    }
    for (const node of model.servers) {
      let line = nodes.querySelector(`[data-server="${node.id}"]`);
      if (!line) { line = document.createElement("span"); line.dataset.server = node.id; nodes.append(line); }
      const value = `S${node.id} · ${text[node.state]} · ${text.term} ${node.term} · ${text.log} ${node.log.length} · ${text.commit} ${node.commitIndex}`;
      if (line.textContent !== value) line.textContent = value;
    }
    panel.hidden = false;
  }
  window.addEventListener("av-language", event => { language = event.detail === "en" ? "en" : "zh"; refresh(); });
  const timer = setInterval(refresh, 200);
  window.addEventListener("pagehide", () => clearInterval(timer), {once:true});
  refresh();
})();
