(() => {
  const mode = new URLSearchParams(location.search).get("activity")?.replace(/^course-/, "");
  const cases = {
    "split-ballot": { target: 5, actions: ["resume", "elect"] },
    "stale-ballot": { target: 2, actions: ["elect"] },
    "heartbeat-window": { target: 1, actions: ["stop"] },
    "prefix-probe": { target: 5, actions: [] },
    "commit-notify": { target: 1, actions: ["append"] },
    "delayed-ack": { target: 1, actions: ["append", "ack"] },
    "current-term-anchor": { target: 1, actions: ["append"] },
    "higher-term-stepdown": { target: 4, actions: ["resume", "elect"] },
    "committed-survival": { target: 1, actions: ["stop"] },
    "replica-catchup": { target: 5, actions: ["resume"] },
  };
  for (const key of window.avRaftPacketFixture(null,null,null,true)) cases["r2-"+key]={target:2,actions:["stop","resume","elect"]};
  for(const key of ["ack-order","floor","quorum","duplicate","lost-role","probe","cap","peer-isolation"])cases["final-"+key]={target:1,actions:["stop","resume","append"]};
  for(const [key,fixture] of Object.entries(capstoneReplicaFixtures))cases["cap-"+key]={...fixture,actions:["stop","resume","elect"]};
  if (!Object.hasOwn(cases, mode)) return;
  const activity = cases[mode];
  const strings = {
    en: {
      simulator: "Raft simulation. Times use a virtual clock.", step: "Advance 5 ms", advance: "Advance 40 ms", reset: "Reset scenario",
      stop: "Stop selected server", resume: "Resume selected server", elect: "Start election at selected server",
      append: "Append client request", drop: "Drop acknowledgments", allow: "Restore acknowledgments",
      server: "Selected server", time: "Virtual time", term: "Term", log: "Log terms", commit: "Committed",
      voted: "Voted for", votes: "Votes", alarm: "Election deadline", next: "Leader nextIndex", match: "Leader matchIndex",
      follower: "Follower", leader: "Leader", candidate: "Candidate", stopped: "Stopped", lost: "Dropped acknowledgments",
    },
    zh: {
      simulator: "Raft 仿真。使用虚拟时钟。", step: "推进 5 毫秒", advance: "推进 40 毫秒", reset: "重置场景",
      stop: "暂停所选节点", resume: "恢复所选节点", elect: "让所选节点参选",
      append: "追加客户端请求", drop: "丢弃确认", allow: "恢复确认",
      server: "所选节点", time: "虚拟时间", term: "任期", log: "日志任期", commit: "已提交",
      voted: "投给", votes: "得票", alarm: "选举截止", next: "领导下个索引", match: "领导匹配位置",
      follower: "跟随者", leader: "领导者", candidate: "候选者", stopped: "已停机", lost: "丢弃确认数",
    },
  };
  let language = new URLSearchParams(location.search).get("avlang") === "en" ? "en" : "zh";
  const panel = document.querySelector("#raft-case");
  const hint = panel.querySelector("[data-raft-hint]");
  const actions = panel.querySelector("[data-raft-actions]");
  const output = panel.querySelector("[data-raft-nodes]");
  const buttons = new Map();
  const selection = document.createElement("select");
  const label = document.createElement("label");
  const caption = document.createElement("span");
  label.append(caption, selection);
  actions.append(label);
  for (const id of [1, 2, 3, 4, 5]) selection.add(new Option("S" + id, id));
  selection.value = String(activity.target);
  let drop = mode === "delayed-ack";
  let discarded = 0;
  let randomState;

  function withFixtureRandom(action) {
    const previous = Math.random;
    Math.random = () => {
      randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
      return randomState / 4294967296;
    };
    try { action(); }
    finally { Math.random = previous; }
  }

  const log = terms => terms.map(term => ({ term, value: "v" }));
  function setup() {
    randomState = 421;
    const model = { time: 0, servers: [], messages: [] };
    withFixtureRandom(() => {
      for (const id of [1, 2, 3, 4, 5]) model.servers.push(raft.server(id, [1, 2, 3, 4, 5].filter(peer => peer !== id)));
      const [a,b,c,d,e] = model.servers;
      if(mode.startsWith("final-"))window.avFinalReplication(mode.slice(6),model,log);
      else if (mode.startsWith("cap-")) seedCapstoneReplica(mode.slice(4),model,log);
      else if (mode.startsWith("r2-")) window.avRaftPacketFixture(mode,model,log);
      else if (mode === "split-ballot") {
        raft.timeout(model, a);
        raft.timeout(model, b);
        c.term = d.term = 2;
        c.votedFor = 1;
        d.votedFor = 2;
        raft.stop(model, e);
      } else if (mode === "stale-ballot") {
        for (const server of model.servers.slice(1)) server.log = log([1, 1]);
        raft.timeout(model, a);
      } else {
        if (mode === "prefix-probe" || mode === "replica-catchup") {
          for (const server of model.servers.slice(0, 4)) server.log = log([1, 2, 2]);
          if (mode === "prefix-probe") e.log = log([1]);
          else raft.stop(model, e);
        }
        if (mode === "current-term-anchor") for (const server of model.servers) server.log = log([1]);
        if (mode === "committed-survival") {
          for (const server of model.servers) {
            server.log = log([1, 1]);
            server.commitIndex = 2;
          }
        }
        if (mode === "higher-term-stepdown") {
          d.term = 4;
          raft.stop(model, d);
        }
        // Start these investigations after a majority vote. RaftScope applies the leader transition.
        raft.timeout(model, a);
        a.voteGranted[b.id] = true;
        a.voteGranted[c.id] = true;
        raft.rules.becomeLeader(model, a);
        for (const server of model.servers.slice(1)) {
          if (server.state !== "stopped") {
            server.term = a.term;
            server.votedFor = a.id;
          }
        }
      }
    });
    playback.pause();
    state.importFromString(JSON.stringify({ checkpoints: [model], maxTime: 0 }));
    selection.value = String(activity.target);
    drop = mode === "delayed-ack";
    discarded = 0;
    update();
  }

  const leader = () => state.current.servers.filter(server => server.state === "leader").sort((a,b) => b.term - a.term)[0];
  const picked = () => state.current.servers.find(server => server.id === Number(selection.value));
  function advance(steps) {
    for (let step = 0; step < steps; step++) {
      if (drop) {
        const model = state.current;
        const replies = model.messages.filter(message => message.type === "AppendEntries" && message.direction === "reply");
        replies.forEach(message => raft.drop(model, message));
        discarded += replies.length;
      }
      state.advance(state.current.time + 5000);
    }
  }

  function operate(command) {
    if (command === "reset") { setup(); return; }
    playback.pause();
    state.fork();
    const model = state.current;
    const target = picked();
    withFixtureRandom(() => {
      if (command === "step" || command === "advance") advance(command === "step" ? 1 : 8);
      if (command === "stop") raft.stop(model, target);
      if (command === "resume") raft.resume(model, target);
      if (command === "elect") raft.timeout(model, target);
      if (command === "append" && leader()) raft.clientRequest(model, leader());
      if (command === "ack") drop = !drop;
    });
    if (command !== "step" && command !== "advance") state.save();
    update();
  }

  for (const command of ["step", "advance", ...activity.actions, "reset"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.raftAction = command;
    button.addEventListener("click", () => operate(command));
    actions.append(button);
    buttons.set(command, button);
  }
  selection.addEventListener("change", refresh);
  function refresh() {
    const t = strings[language];
    const current = state.current;
    const head = leader();
    const target = picked();
    caption.textContent = t.server + " ";
    hint.textContent = `${t.simulator} ${t.time} ${current.time / 1000} ms${mode === "delayed-ack" ? ` · ${t.lost} ${discarded}` : ""}`;
    for (const [key, item] of buttons) {
      item.textContent = t[key === "ack" ? (drop ? "allow" : "drop") : key];
      item.disabled = key === "append" ? !head
        : key === "resume" ? target.state !== "stopped"
        : key === "stop" || key === "elect" ? target.state === "stopped"
        : false;
    }
    for (const server of current.servers) {
      let row = output.querySelector(`[data-server="${server.id}"]`);
      if (!row) { row = document.createElement("span"); row.dataset.server = server.id; output.append(row); }
      const votes = 1 + Object.values(server.voteGranted).filter(Boolean).length;
      const alarm = server.electionAlarm < 1e20 ? (server.electionAlarm / 1000).toFixed(1) + " ms" : "–";
      const replication = head && head.id !== server.id
        ? ` · ${t.next} ${head.nextIndex[server.id]} · ${t.match} ${head.matchIndex[server.id]}` : "";
      const value = `S${server.id} · ${t[server.state]} · ${t.term} ${server.term} · ${t.log} [${server.log.map(entry => entry.term)}] · ${t.commit} ${server.commitIndex} · ${t.voted} ${server.votedFor ?? "–"}${server.state === "candidate" ? ` · ${t.votes} ${votes}` : ""} · ${t.alarm} ${alarm}${replication}`;
      if (row.textContent !== value) row.textContent = value;
    }
  }

  function update() { render.update(); refresh(); }
  window.addEventListener("av-language", event => { language = event.detail === "en" ? "en" : "zh"; if (!panel.hidden) refresh(); });
  $(function () {
    setup();
    panel.hidden = false;
    panel.dataset.raftFixture = mode;
    window.avRaftFixtureEvidence = () => ({ mode, discarded });
    const timer = setInterval(refresh, 250);
    window.addEventListener("pagehide", () => clearInterval(timer), { once: true });
  });
})();
