(() => {
  const room = location.pathname.split("/")[2];
  let language = new URLSearchParams(location.search).get("avlang") === "en" ? "en" : "zh";
  const en = () => language === "en";
  window.addEventListener("av-language", event => { language = event.detail === "en" ? "en" : "zh"; });
  const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const finite = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
  const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const requireValue = (value, message) => { if (!value) throw Error(message); };

  if (room === "circuits") window.avPracticeAdapter = {
    read: () => window.avCircuitExport(),
    async restore(project) {
      requireValue(window.validateCanonicalJson(project).valid, "Invalid CircuitVerse project");
      requireValue(Object.keys(project.circuits).length <= 24, "Too many circuit tabs");
      const previous = await window.avCircuitExport();
      try {
        if (!(await window.importCanonical(project)).success) throw Error("Circuit import failed");
      } catch (error) {
        await window.importCanonical(previous);
        throw error;
      }
    },
  };

  if (room === "parser-lab") {
    const model = () => window.monaco?.editor.getModels()[0];
    const views = ["ast-view", "token-view", "flow-view", "calls-view"];
    window.avPracticeAdapter = {
      read() {
        const source = model()?.getValue();
        requireValue(typeof source === "string" && source.length <= 24000, "Invalid source length");
        const view = views.find(id => document.getElementById(id)?.getAttribute("aria-pressed") === "true");
        return { source, view };
      },
      restore(data) {
        requireValue(record(data) && typeof data.source === "string" && data.source.length <= 24000 && model(), "Invalid source file");
        model().setValue(data.source);
        if (views.includes(data.view)) document.getElementById(data.view)?.click();
      },
    };
  }

  if (room === "training-lab") window.avPracticeAdapter = {
    read: () => window.avPlaygroundPractice.read(),
    restore: data => window.avPlaygroundPractice.restore(data),
  };

  if (room === "structures") {
    const selector = document.getElementById("algorithmSelector");
    const methods = new Set([
      "insertAction", "deleteAction", "findAction", "printAction", "clearAction", "insertElement", "deleteElement",
      "findElement", "clearTable", "printTable", "removeSmallest", "clearHeap", "buildHeap", "push", "pop", "enqueue", "dequeue",
      "clear", "clearAll", "clearData", "doUnion", "changePathCompression", "changeUnionByRank", "changeRankType",
    ]);
    const supports = id => typeof id === "string" && /^(?:Tree\.|Heap\.|Stack\.|Queue\.|Hash\.|DisjointSet$)/.test(id)
      && [...selector.options].some(option => option.value === id);
    function validate(data) {
      requireValue(record(data) && supports(data.algorithm) && Array.isArray(data.actions) && data.actions.length <= 150, "Unsupported structure file");
      const target = data.algorithm.split(".").reduce((namespace, name) => namespace[name], Algorithm);
      const hash = data.algorithm.startsWith("Hash.");
      requireValue(data.size === null || hash && [7, 13, 23, 41].includes(data.size), "Invalid hash table size");
      requireValue(data.hash === null || hash && ["int", "ALPHANUM"].includes(data.hash), "Invalid hash mode");
      requireValue(data.degree === null || data.algorithm === "Tree.BTree" && integer(data.degree, 3, 7), "Invalid tree degree");
      for (const [method, args] of data.actions) {
        requireValue(methods.has(method) && typeof target?.prototype[method] === "function" && Array.isArray(args) && args.length <= 24,
          "Invalid structure action");
        if (method === "buildHeap") {
          const [values] = args;
          requireValue(args.length === 1 && (values === "reversed" || Array.isArray(values) &&
            values.length > 0 && values.length <= 31 && values.every(value => finite(value,-999999,999999))), "Invalid heap values");
        } else {
          requireValue(args.every(arg => typeof arg === "boolean" || finite(arg, -999999, 999999) ||
            typeof arg === "string" && arg.length <= 40 && !/[<>\u0000-\u001f]/.test(arg)), "Invalid structure values");
        }
      }
      return data;
    }
    const clear = document.createElement("button");
    clear.type = "button";
    const sortId = "Sort.Comparison";
    const sortMethods = ["insertion", "selection", "bubble", "quick", "merge", "shell"];
    const validValues = values => Array.isArray(values) && values.length >= 1 && values.length <= 200 &&
      values.every(value => integer(value, 1, 99));
    const sortForm = document.createElement("div");
    const sortInput = document.createElement("input");
    sortInput.maxLength = 800;
    sortInput.placeholder = "9, 4, 9, 2";
    const sortLabel = document.createElement("label");
    const caption = document.createElement("span");
    sortLabel.append(caption, sortInput);
    const apply = document.createElement("button");
    apply.type = "button";
    const error = document.createElement("output");
    error.setAttribute("aria-live", "polite");
    sortForm.append(sortLabel, apply, error);
    function showSortControls() {
      sortForm.hidden = selector.value !== sortId;
      clear.hidden = !sortForm.hidden;
      error.textContent = "";
    }
    function translate() {
      clear.textContent = en() ? "Clear current structure" : "清空当前结构";
      caption.textContent = en() ? "Array values (1–99) " : "数组数值（1–99）";
      apply.textContent = en() ? "Load array" : "载入数组";
    }
    apply.onclick = () => {
      const tokens = sortInput.value.trim().split(/[\s,，]+/);
      const values = tokens.map(Number);
      if (!tokens.every(token => /^\d{1,2}$/.test(token)) || !validValues(values)) {
        error.textContent = en() ? "Enter 1–200 integers between 1 and 99." : "填入 1–200 个整数。范围为 1–99。";
        return;
      }
      error.textContent = "";
      currentAlgorithm.resetAll(values);
    };
    sortInput.onkeydown = event => { if (event.key === "Enter") { event.preventDefault(); apply.click(); } };
    translate();
    showSortControls();
    window.addEventListener("av-structure-selected", showSortControls);
    window.addEventListener("av-language", translate);
    clear.onclick = () => { if (selector.value) initAlgorithm(selector.value); };
    selector.after(clear);
    selector.closest("h2").after(sortForm);
    window.avPracticeAdapter = {
      read() {
        if (selector.value === sortId) {
          return { algorithm: sortId, method: currentAlgorithm.algorithmSelect.value,
            input: currentAlgorithm.oldArrayData.slice(), values: currentAlgorithm.arrayData.slice() };
        }
        const data = { algorithm: selector.value, size: Number(currentAlgorithm?.sizeSelect?.value) || null,
          hash: currentAlgorithm?.hashSelect?.value ?? null, degree: Number(currentAlgorithm?.maxDegreeSelect?.value) || null,
          preemptive: currentAlgorithm?.preemptiveSplitBox?.checked ?? false,
          actions: currentAlgorithm?.actionHistory.map(([fn,args]) => [fn.name.replace(/^bound /,""), args]) };
        return validate(data);
      },
      restore(data) {
        if (data?.algorithm === sortId) {
          requireValue(sortMethods.includes(data.method) && validValues(data.input) && validValues(data.values), "Invalid sorting input");
          const sorted = data.input.slice().sort((a, b) => a - b);
          const finished = sorted.join() === data.values.join();
          requireValue(finished || data.input.join() === data.values.join(), "Invalid sorting result");
          initAlgorithm(sortId);
          sortInput.value = data.input.join(", ");
          currentAlgorithm.resetAll(data.input);
          currentAlgorithm.algorithmSelect.value = data.method;
          if (finished && data.input.join() !== data.values.join()) {
            currentAlgorithm.runSortCallback();
            currentAlgorithm.animationManager.skipForward();
          }
          return;
        }
        validate(data);
        initAlgorithm(data.algorithm);
        for (const [value, field] of [[data.size, currentAlgorithm.sizeSelect], [data.hash, currentAlgorithm.hashSelect], [data.degree, currentAlgorithm.maxDegreeSelect]]) {
          if (value === null) continue;
          requireValue(field && [...field.options].some(option => option.value === String(value)), "Unsupported structure setting");
          field.value = String(value);
          field.dispatchEvent(new Event("change"));
        }
        if (data.preemptive === true && currentAlgorithm.preemptiveSplitBox && !currentAlgorithm.preemptiveSplitBox.disabled) {
          if (!currentAlgorithm.preemptiveSplitBox.checked) currentAlgorithm.preemptiveSplitBox.click();
        }
        for (const [method, args] of data.actions) {
          requireValue(typeof currentAlgorithm[method] === "function", "Unsupported action for this structure");
          currentAlgorithm.implementAction(currentAlgorithm[method].bind(currentAlgorithm), ...args);
          currentAlgorithm.animationManager.skipForward();
        }
      },
    };
  }

  if (room === "git") {
    const refName = name => typeof name === "string" && /^(?!__proto__$|constructor$|prototype$)[a-zA-Z0-9_./-]{1,120}$/.test(name);
    function graph(tree) {
      requireValue(record(tree) && record(tree.branches) && record(tree.commits) && record(tree.tags) && record(tree.HEAD), "Invalid Git graph");
      const commits = Object.entries(tree.commits);
      requireValue(commits.length > 0 && commits.length <= 350 && tree.HEAD.id === "HEAD" &&
        tree.commits.C0?.parents?.length === 0, "Invalid Git root or graph size");
      const reachable = new Set();
      const visiting = new Set();
      function visit(id) {
        requireValue(refName(id) && Object.hasOwn(tree.commits, id) && !visiting.has(id), "Invalid commit graph");
        if (reachable.has(id)) return;
        const node = tree.commits[id];
        requireValue(record(node) && node.id === id && Array.isArray(node.parents) && node.parents.length <= 16, "Invalid commit");
        visiting.add(id);
        node.parents.forEach(visit);
        visiting.delete(id);
        reachable.add(id);
      }
      commits.forEach(([id]) => visit(id));
      const names = new Set([...reachable, "HEAD"]);
      for (const refs of [tree.branches, tree.tags]) for (const [name, ref] of Object.entries(refs)) {
        requireValue(refName(name) && !names.has(name) && record(ref) && ref.id === name && reachable.has(ref.target), "Invalid Git reference");
        names.add(name);
      }
      requireValue(refName(tree.HEAD.target) && (reachable.has(tree.HEAD.target) || Object.hasOwn(tree.branches, tree.HEAD.target)), "Invalid HEAD");
      return tree;
    }
    window.avPracticeAdapter = {
      read: () => graph(window.avGitTree()),
      restore(data) { window.avGitPracticeLoad(graph(data)); },
    };
  }

  if (room === "systems") {
    const quantumField = document.getElementById("quantumInput");
    function read() {
      return { processes, algorithm: activeAlgoKey, quantum: Number(quantumField.value) };
    }
    function check({ processes: rows, algorithm, quantum }) {
      requireValue(ALGORITHMS.some(item => item.key === algorithm) && integer(quantum, 1, 1000) && Array.isArray(rows) && rows.length <= 32,
        "Invalid scheduling configuration");
      const ids = new Set();
      for (const row of rows) {
        requireValue(record(row) && integer(row.id, 1, 99999) && !ids.has(row.id) &&
          typeof row.name === "string" && /^[\p{L}\p{N} _.-]{1,24}$/u.test(row.name) &&
          integer(row.arrival, 0, 10000) && integer(row.burst, 1, 1000) &&
          integer(row.priority, 1, 1000) && integer(row.queue, 0, 1), "Invalid process");
        ids.add(row.id);
      }
    }
    function renderScheduler() {
      renderProcessTable();
      const numberFields = document.querySelectorAll("#processBody input[type=number], input[data-field][type=number]");
      for (const input of numberFields) {
        input.max = input.dataset.field === "arrival" ? "10000" : "1000";
        input.required = true;
      }
      quantumField.max = "1000";
      quantumField.required = true;
      document.getElementById("addRowBtn").disabled = processes.length >= 32;
    }
    window.avPracticeAdapter = {
      read() { const data = read(); check(data); return data; },
      restore(data) {
        check(data);
        processes = data.processes.map(({ id, name, arrival, burst, priority, queue }) => ({ id, name, arrival, burst, priority, queue }));
        nextId = Math.max(0, ...processes.map(row => row.id)) + 1;
        activeAlgoKey = data.algorithm;
        quantumField.value = String(data.quantum);
        renderScheduler(); renderTabs(); updateAlgoDesc();
        if (processes.length) runSimulation();
        else showEmpty();
      },
    };
    function showEmpty() {
      stopPlayback();
      lastResult = null;
      lastScheduledInputs = null;
      document.getElementById("resultsPanel").style.display = "none";
      document.getElementById("emptyPanel").style.display = "block";
    }
    const add = document.getElementById("addRowBtn");
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = add.className;
    clear.dataset.clearProcesses = "";
    clear.textContent = en() ? "Clear processes" : "清空进程";
    add.after(clear);
    clear.onclick = () => { processes = []; nextId = 1; renderScheduler(); showEmpty(); };
    window.addEventListener("av-language", () => { clear.textContent = en() ? "Clear processes" : "清空进程"; });
    add.addEventListener("click", renderScheduler);
    const run = document.getElementById("runBtn");
    run.addEventListener("click", event => {
      if (!processes.length) {
        event.stopImmediatePropagation();
        showEmpty();
        return;
      }
      const fields = [...document.querySelectorAll("input[data-field], select[data-field]"), quantumField];
      try {
        requireValue(fields.every(field => field.checkValidity()), "Invalid schedule");
        check(read());
      } catch {
        event.stopImmediatePropagation();
        window.avDialog(en() ? "Enter valid process values and quantum." : "请检查进程数值与时间片。");
      }
    }, true);
    renderScheduler();
  }

  if (room === "events") {
    const params = new URLSearchParams(location.search);
    // RaftScope's clock uses microseconds. Only future sends use a new delay.
    const delays = { fast: [2000, 5000], normal: [10000, 15000], slow: [40000, 65000] };
    const latency = document.createElement("select");
    for (const [name, [min, max]] of Object.entries(delays)) latency.add(new Option(`${min / 1000}–${max / 1000} ms`, name));
    const latencyLabel = document.createElement("label");
    const latencyCaption = document.createElement("span");
    latencyLabel.append(latencyCaption, latency);
    function setDelay(name) {
      [MIN_RPC_LATENCY, MAX_RPC_LATENCY] = delays[name];
      latency.value = name;
    }
    latency.onchange = () => { state.fork(); setDelay(latency.value); };
    function validate(model) {
      requireValue(record(model) && finite(model.time, 0, 3.6e9) && Array.isArray(model.servers) &&
        [3, 5, 7].includes(model.servers.length) && Array.isArray(model.messages) && model.messages.length <= 500, "Invalid Raft scene");
      const size = model.servers.length;
      const validEntry = entry => record(entry) && integer(entry.term, 0, 100000) && typeof entry.value === "string" && entry.value.length <= 30;
      for (const [index, node] of model.servers.entries()) {
        requireValue(record(node) && node.id === index + 1 && ["stopped", "follower", "candidate", "leader"].includes(node.state) &&
          integer(node.term, 0, 100000) && Array.isArray(node.peers) && node.peers.length === size - 1 &&
          new Set(node.peers).size === size - 1 && node.peers.every(id => integer(id, 1, size) && id !== node.id) &&
          Array.isArray(node.log) && node.log.length <= 300 && node.log.every(validEntry) &&
          integer(node.commitIndex, 0, node.log.length) && finite(node.electionAlarm, 0, util.Inf) &&
          (node.votedFor === null || integer(node.votedFor, 1, size)), "Invalid Raft node");
        for (const peer of node.peers) {
          requireValue(typeof node.voteGranted?.[peer] === "boolean" && integer(node.matchIndex?.[peer], 0, 301) &&
            integer(node.nextIndex?.[peer], 1, 301) && finite(node.rpcDue?.[peer], 0, util.Inf) &&
            finite(node.heartbeatDue?.[peer], 0, util.Inf), "Invalid replication state");
        }
      }
      for (const msg of model.messages) {
        requireValue(record(msg) && integer(msg.from, 1, size) && integer(msg.to, 1, size) && integer(msg.term, 0, 100000) &&
          ["RequestVote", "AppendEntries"].includes(msg.type) && ["request", "reply"].includes(msg.direction) &&
          finite(msg.sendTime, 0, util.Inf) && finite(msg.recvTime, 0, util.Inf) &&
          (!msg.entries || Array.isArray(msg.entries) && msg.entries.length <= 300 && msg.entries.every(validEntry)), "Invalid Raft message");
      }
      return model;
    }
    function restore({ latency: delay = "normal", ...model }) {
      validate(model);
      requireValue(Object.hasOwn(delays, delay), "Invalid message latency");
      playback.pause();
      setDelay(delay);
      NUM_SERVERS = model.servers.length;
      state.importFromString(JSON.stringify({ checkpoints: [model], maxTime: model.time }));
      size.value = String(NUM_SERVERS);
      render.rebuildServers();
      render.update();
    }
    window.avPracticeAdapter = { read: () => ({ ...validate(state.current), latency: latency.value }), restore };
    const bar = document.createElement("div");
    bar.className = "raft-case";
    const size = document.createElement("select");
    for (const count of [3, 5, 7]) size.add(new Option(String(count), String(count)));
    size.value = "5";
    const start = document.createElement("button");
    start.type = "button";
    const payload = document.createElement("input");
    payload.id = "av-raft-payload";
    payload.type = "text";
    payload.maxLength = 24;
    const request = document.createElement("button");
    request.type = "button";
    const status = document.createElement("output");
    const translate = () => {
      size.setAttribute("aria-label", en() ? "Cluster size" : "节点数");
      latencyCaption.textContent = en() ? "Message latency " : "消息延迟 ";
      start.textContent = en() ? "New cluster" : "新建集群";
      payload.setAttribute("aria-label", en() ? "Log value" : "日志值");
      payload.placeholder = en() ? "Log value" : "日志值";
      request.textContent = en() ? "Send to leader" : "发给主节点";
    };
    translate();
    window.addEventListener("av-language", translate);
    start.onclick = () => {
      const peers = Array.from({length: Number(size.value)}, (_, i) => i + 1);
      restore({ time: 0, messages: [], latency: latency.value, servers: peers.map(id => raft.server(id, peers.filter(peer => peer !== id))) });
      status.textContent = "";
    };
    request.onclick = () => {
      const value = payload.value.trim();
      const leader = state.current.servers.find(server => server.state === "leader");
      if (!value || !leader) {
        status.textContent = !value ? (en() ? "Enter a log value." : "先填日志值。")
          : (en() ? "Run the election first." : "先运行选举。");
        return;
      }
      state.fork();
      raft.clientRequest(state.current, leader, value);
      state.save();
      render.update();
      status.textContent = en() ? `Sent to S${leader.id}. Hover on the log to inspect the value.` : `已发给 S${leader.id}。悬停查看日志值。`;
    };
    bar.append(size, start, latencyLabel, payload, request, status);
    document.getElementById("raft-case").before(bar);
    setDelay(Object.hasOwn(delays, params.get("latency")) ? params.get("latency") : "normal");
    if (["3", "7"].includes(params.get("cluster"))) $(function () {
      size.value = params.get("cluster");
      start.click();
    });
  }
})();
