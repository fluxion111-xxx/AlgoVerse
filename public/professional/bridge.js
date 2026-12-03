// The embedding site requests observations or a bounded, room-specific operation.
(() => {
  const path = location.pathname.split("/")[2];
  const params = new URLSearchParams(location.search);
  if (params.has("avlang")) {
    document.documentElement.dataset.workbenchEngine = path;
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "/professional/workbench-ui.css";
    document.head.append(stylesheet);
    const controls = document.createElement("script");
    controls.src = "/professional/workbench-ui.js";
    document.head.append(controls);
  }
  const treeForDatabase = path === "structures" && params.get("avroom") === "database" && params.get("algorithm") === "Tree.BPlusTree";
  const room = treeForDatabase ? "database" : ({ "camera-lab": "graphics", "training-lab": "learning", "notebook-lab": "programming", "execution-lab": "programming", "parser-lab": "compiler" }[path] ?? path);
  const host = new URL(location.href).origin;
  const practice = new URLSearchParams(location.search).get("practice") === "1";
  if (practice) document.addEventListener("DOMContentLoaded", () => {
    const script = document.createElement("script");
    script.src = "/professional/practice.js";
    document.head.append(script);
  }, { once: true });
  const id = (key) => document.getElementById(key);
  const text = (selector) =>
    document.querySelector(selector)?.textContent?.trim();
  const value = (key) => id(key)?.value;
  const shown = (element) => !!element?.getClientRects().length;
  const latestErrors = [];
  let liveRunId;
  let liveRunRevision;
  let liveBusy = false;
  function stamp(value) {
    const source = JSON.stringify(value);
    let hash = 2166136261;
    for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16);
  }
  const scopeIds = new WeakMap();
  function circuitConfig(scope) {
    if (!scopeIds.has(scope)) scopeIds.set(scope, crypto.randomUUID());
    const inputs = (scope.Input ?? []).map((node, index) => ({ index, label: node.label, value: node.state, bits: node.bitWidth }));
    const nodes = scope.allNodes ?? [];
    const indices = new Map(nodes.map((node, index) => [node, index]));
    const topology = nodes.map((node) => [node.parent?.objectType, node.bitWidth, node.connections?.map((other) => indices.get(other))]);
    return { controls: inputs.slice(0, 40), revision: stamp([scopeIds.get(scope), inputs, topology, (scope.Output ?? []).map((pin) => pin.state)]) };
  }
  function networkConfig(st) {
    const nodes = Object.values(st.nodes).map((node) => ({ id: node.id, name: node.name, type: node.type, interfaces: node.ifaces?.map((i) => [i.ip, i.up, i.linkId]) }));
    const links = Object.values(st.links).map((link) => ({ id: link.id, ends: [link.a, link.b], delayMs: link.delayUs / 1000, lossPercent: link.lossPct, bandwidthBps: link.bandwidthBps }));
    return { controls: { nodes: nodes.slice(0, 16), links: links.slice(0, 16) }, revision: stamp([st.seed, st.scenario?.id, st.seq, st.time, st.mode, nodes, links]) };
  }
  function latestPing(node) {
    const lines = node.terminal;
    if (!lines?.length) return null;
    const header = lines.findLastIndex((line) => /^--- [\d.]+ ping statistics ---$/.test(line));
    // A new probe may already be running. Do not reuse the previous probe's result.
    if (header < 0 || lines.findLastIndex((line) => line.startsWith("PING ")) > header) return null;
    const packets = /^(\d+) packets transmitted, (\d+) received, (?:\+\d+ errors, )?(\d+)% packet loss$/.exec(lines[header + 1]);
    if (!packets) return null;
    const rtt = /^rtt min\/avg\/max = ([\d.]+)\/([\d.]+)\/([\d.]+) ms$/.exec(lines[header + 2]);
    return { node: node.id, target: lines[header].split(" ")[1], sent: Number(packets[1]), received: Number(packets[2]),
      lossPercent: Number(packets[3]), averageRttMs: rtt ? Number(rtt[2]) : null };
  }
  const circuitLesson = params.get("activity");
  if (room === "circuits" && circuitLesson && /^digital-[a-z0-9-]+$/.test(circuitLesson)) {
    const deadline = Date.now() + 12000;
    const loadProject = setInterval(async () => {
      if (Date.now() >= deadline) clearInterval(loadProject);
      if (!window.importCanonical || !window.globalScope || !id("simulationArea")) return;
      clearInterval(loadProject);
      try {
        const file = await fetch(`course/${circuitLesson}.json`, { credentials: "omit" });
        if (!file.ok) throw new Error("CircuitVerse course project is unavailable");
        const result = await window.importCanonical(await file.json());
        if (!result.success) throw new Error("CircuitVerse course project failed validation");
        document.body.dataset.courseProject = circuitLesson;
      } catch (error) {
        const message = document.createElement("p");
        message.setAttribute("role", "alert");
        message.textContent = "课程工程加载失败 / Could not load the course circuit.";
        document.body.prepend(message);
        console.error(error);
      }
    }, 80);
  }
  const networkLesson = params.get("activity");
  if (room === "networks" && ["gs-first-ping", "tcp-congestion", "ospf-reroute", "arp-resolve", "vlan-trunk",
      "dns-recursive", "icmp-traceroute", "frag-pmtud", "sw-learning", "dhcp-dora", "ip-lpm", "nat-pat",
      "link-fcs", "sw-aging", "arp-router", "vlan-intervlan", "frag-basic", "static-multihop", "rip-split-horizon", "rip-failure",
      "ospf-adjacency", "bgp-ebgp", "bgp-ibgp", "tcp-handshake", "tcp-teardown", "tcp-fastretx", "tcp-flowcontrol", "tcp-rto", "dns-caching",
      "link-coding", "link-framing", "link-domains", "gs-filters", "gs-stepping", "rip-metric", "ospf-cost", "bgp-path",
      "udp-unreachable", "nat-portforward", "sw-multi", "gs-sniffer", "arp-cache", "vlan-access", "ip-two-subnets",
      "ip-gateway", "static-2router", "static-default", "rip-basic", "udp-basics", "tcp-reliability"].includes(networkLesson) || room === "networks" && typeof finalNetCases !== "undefined" && (Object.hasOwn(finalNetCases,networkLesson) || typeof capstoneNetCases !== "undefined" && Object.hasOwn(capstoneNetCases,networkLesson))) {
    const deadline = Date.now() + 10000;
    const openLesson = setInterval(() => {
      if (Date.now() >= deadline) clearInterval(openLesson);
      const simulator = window.__netsim?.get();
      if (!simulator?.st || !window.__labs) return;
      clearInterval(openLesson);
      const scenario = /^(final|cap)-/.test(networkLesson) ? finalNetworkSession(networkLesson) : window.__labs.build(networkLesson);
      if (scenario) simulator.loadScenario(scenario);
      if (networkLesson === "gs-first-ping") {
        const collapse = setInterval(() => {
          const current = window.__netsim?.get();
          if (current?.st?.scenario?.id === networkLesson) { current.setLabOpen(false); clearInterval(collapse); }
          else if (Date.now() >= deadline) clearInterval(collapse);
        }, 50);
      }
    }, 50);
  }
  const schedulerLesson = params.get("lesson") ?? "";
  if (room === "systems" && (/^(r2|final|cap)-/.test(schedulerLesson) || ["priority-starvation", "foreground-arrival", "convoy", "idle-gaps", "priority-blocking", "arrival-boundary"].includes(schedulerLesson))) {
    document.addEventListener("DOMContentLoaded", () => {
      const setup = document.createElement("script");
      setup.src = "/professional/systems-course-setup.js";
      if (/^(final|cap)-/.test(schedulerLesson)) {
        const policies=document.createElement("script");
        policies.src=schedulerLesson.startsWith("cap-")?"/professional/capstone-scheduling.js":"/professional/final-scheduling.js";
        policies.onload=()=>document.head.append(setup);document.head.append(policies);
      } else document.head.append(setup);
    }, {once:true});
  }
  window.addEventListener("error", (e) => {
    if (e.message) {
      latestErrors.push(e.message.slice(0, 300));
      if (latestErrors.length > 3) latestErrors.shift();
    }
  });
  const readers = {
    programming() {
      return window.avExecutionState?.() ?? window.avNotebookState?.() ?? { status: "loading" };
    },
    circuits() {
      const scope = window.globalScope;
      if (!scope) return {};
      const elements = Object.entries(scope).filter(
        ([key, items]) =>
          /^[A-Z]/.test(key) && Array.isArray(items) && items.length,
      );
      const config = circuitConfig(scope);
      return {
        ...config,
        runId: config.revision === liveRunRevision ? liveRunId : undefined,
        outputs: (scope.Output ?? []).slice(0, 32).map((item) => ({ label: item.label, value: item.state })),
        circuit: scope.name,
        components: elements.map(([k, v]) => [k, v.length]),
        signals: elements
          .flatMap(([type, items]) =>
            items.slice(0, 10).map((x) => ({
              type,
              x: x.x,
              y: x.y,
              label: x.label,
              input: x.state,
              pins: x.nodeList?.slice(0, 8).map((n) => n.value),
            })),
          )
          .slice(0, 40),
        wires: scope.wires?.length,
        message: shown(id("MessageDiv")) ? text("#MessageDiv") : undefined,
      };
    },
    learning() {
      const state = window.avPlaygroundEvidence?.(false);
      return {
        epoch: text("#iter-number")?.replaceAll(",", ""),
        lossTrain: text("#loss-train"),
        lossTest: text("#loss-test"),
        learningRate: value("learningRate"),
        activation: value("activations"),
        problem: value("problem"),
        regularization: value("regularizations"),
        layers: text("#num-layers"),
        batchSize: value("batchSize"),
        noise: value("noise"),
        trainingShare: value("percTrainData"),
        updates: state?.updates,
        trainSize: state?.trainSize,
        testSize: state?.testSize,
        evaluation: window.avEvaluationEvidence?.(),
        settings: location.hash.slice(1, 1000),
      };
    },
    graphics() {
      return window.avCameraState?.() ?? { status: document.body?.dataset.webgl ?? "loading" };
    },
    git() {
      return {
        level: window.avGitLevelEvidence?.(),
        command: value("commandTextField"),
        history: id("commandLineHistory")?.innerText?.slice(-1600),
        graph:
          window.avGitTree?.() ||
          Array.from(
            document.querySelectorAll("svg text"),
            (e) => e.textContent,
          ).slice(0, 55),
        level: document.querySelector("#levelToolbarMount")?.innerText,
      };
    },
    events() {
      const s = window.state?.current;
      if (!s) return {};
      return {
        time: s.time,
        ...(practice && { messageLatencyMs: [MIN_RPC_LATENCY / 1000, MAX_RPC_LATENCY / 1000] }),
        fixture: window.avRaftFixtureEvidence?.(),
        servers: s.servers.map((n) => ({
          id: n.id,
          role: n.state,
          term: n.term,
          votedFor: n.votedFor,
          electionDeadline: n.electionAlarm < 1e20 ? n.electionAlarm : null,
          commitIndex: n.commitIndex,
          entries: n.log.slice(-4),
        })),
        messages: s.messages
          ?.slice(0, 10)
          .map((m) => ({ type: m.type, from: m.from, to: m.to, term: m.term })),
      };
    },
    compiler() {
      const m = window.monaco?.editor.getModels()[0];
      if (!m) return {};
      const parsed = window.avParsedVersion === m.getVersionId();
      const valid = parsed && !id("info")?.classList.contains("alert");
      const view = valid ? window.avParserState?.() : undefined;
      return {
        code: m.getValue().slice(0, 2500),
        status: parsed ? text("#info") : "pending parse",
        tokens: valid ? value("tokens")?.slice(0, 1100) : undefined,
        syntax: valid ? value("syntax")?.slice(0, 1400) : undefined,
        options: ["range", "loc", "comment"].filter((k) => id(k)?.checked),
        selectedText: view?.selectedText?.slice(0, 900),
        analysis: view?.analysis,
      };
    },
    structures() {
      const a = window.currentAlgorithm;
      if (!a) return { algorithm: value("algorithmSelector") };
      const nodes = [];
      const visit = (n) => {
        if (!n || nodes.length >= 40) return;
        if (Array.isArray(n.keys) && Array.isArray(n.children)) {
          nodes.push(n.keys.slice(0, n.numKeys));
          n.children.slice(0, n.numKeys + 1).forEach(visit);
          return;
        }
        if (n.data == null) return;
        nodes.push([n.data, n.left?.data, n.right?.data]);
        visit(n.left);
        visit(n.right);
      };
      visit(a.treeRoot);
      return {
        algorithm: value("algorithmSelector"),
        tree: nodes,
        array:
          a.arrayData?.slice(0, 40) ??
          a.heapArray?.slice(0, 40) ??
          a.tableCells?.slice(0, 40) ??
          a.stack?.slice(-40).map((node) => node.elem) ??
          a.queue?.slice(0, 40).map((node) => node.elem) ??
          a.setData?.slice(0, 40),
        inputs: Array.from(
          document.querySelectorAll(
            "#algorithmSpecificControls input[type=text]",
          ),
          (x) => x.value,
        ),
        commands: a.commands?.slice(-8).map((v) => String(v).slice(0, 140)),
        animation: text("#generalAnimationControls .status"),
      };
    },
    systems() {
      return {
        algorithm:
          typeof activeAlgoKey === "string" ? activeAlgoKey : undefined,
        processes: Array.from(id("processRows")?.rows || [], (r) =>
          Array.from(r.querySelectorAll("[data-field]"), (x) => x.value),
        ),
        quantum: value("quantumInput"),
        lastRun:
          typeof lastScheduledInputs === "object"
            ? lastScheduledInputs
            : undefined,
        error:
          typeof schedulerError === "string" && schedulerError
            ? schedulerError
            : undefined,
        stats: Array.from(id("statsBody")?.rows || [], (r) => r.innerText),
        averages: text("#statsFoot"),
        playback: text("#readoutText"),
      };
    },
    networks() {
      const s = window.__netsim?.get();
      if (!s?.st) return {};
      const st = s.st;
      const config = networkConfig(st);
      const nodes = Object.values(st.nodes);
      return {
        ...config,
        runId: config.revision === liveRunRevision ? liveRunId : undefined,
        probes: nodes.filter((node) => node.type === "host").map(latestPing).filter(Boolean).slice(0, 12),
        counters: Object.values(st.links).slice(0, 16).map((link) => ({ id: link.id, ...link.stats })),
        wireLosses: st.log.filter(({ text }) => /^link \d+: frame \d+ lost on the wire$/.test(text)).slice(-8),
        scenario: st.scenario?.id,
        checks: st.scenario?.results,
        time: st.time,
        mode: st.mode,
        nodes: nodes
          .slice(0, 16)
          .map((n) => ({
            name: n.name,
            type: n.type,
            interfaces: n.ifaces
              ?.slice(0, 4)
              .map((i) => ({ name: i.name, ip: i.ip })),
            terminal: n.terminal?.slice(-3),
          })),
        links: Object.keys(st.links).length,
        queued: st.queued,
        error: s.error,
        selectedPacket: s.selectedFrame,
      };
    },
  };
  async function waitForEngine(ready) {
    const deadline = performance.now() + 4500;
    while (performance.now() < deadline) {
      const value = ready();
      if (value) return value;
      await new Promise((next) => setTimeout(next, 35));
    }
    throw Error("Engine did not confirm the operation");
  }
  function runCircuit(command, revision) {
    const scope = window.globalScope;
    if (!scope || !window.avCircuitRun || circuitConfig(scope).revision !== revision || !Array.isArray(command.inputs) || command.inputs.length > 16) return false;
    const before = new Map();
    for (const { index, value } of command.inputs) {
      const pin = Number.isInteger(index) && index >= 0 && index < 40 && scope.Input?.[index];
      if (!pin || before.has(pin) || !Number.isSafeInteger(value) || value < 0 || value >= 2 ** Math.min(pin.bitWidth, 32)) return false;
      before.set(pin, pin.state);
    }
    command.inputs.forEach(({ index, value }) => { scope.Input[index].state = value; });
    if (window.avCircuitRun()) return true;
    for (const [pin, value] of before) pin.state = value;
    return false;
  }
  async function runNetwork(command, revision) {
    const get = window.__netsim?.get;
    const st = get?.().st;
    const link = st?.links[command.linkId];
    if (!link || st.mode !== "paused" || networkConfig(st).revision !== revision ||
      !Number.isSafeInteger(command.linkId) || !Number.isFinite(command.delayMs) || command.delayMs < 0 || command.delayMs > 2000 ||
      !Number.isFinite(command.lossPercent) || command.lossPercent < 0 || command.lossPercent > 100) return false;
    let probe, probePid;
    if (command.probe) {
      const { from, to } = command.probe;
      const source = st.nodes[from], target = st.nodes[to];
      const ip = target?.ifaces?.find((iface) => iface.up && Number.isInteger(iface.ip) && iface.ip > 0)?.ip;
      if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from === to || source?.type !== "host" || target?.type !== "host" || ip === undefined) return false;
      if (Object.values(source.procs).some((process) => process.kind === "ping")) return false;
      const address = [24, 16, 8, 0].map((offset) => (ip >>> offset) & 255).join(".");
      probe = { type: "runCmd", node: from, line: `ping -c 2 ${address}` };
      probePid = source.nextPid;
    } else if (!st.queued) return false;
    const delayUs = Math.round(command.delayMs * 1000);
    get().send({ type: "setLink", id: command.linkId, props: { delayUs, lossPct: command.lossPercent } });
    await waitForEngine(() => {
      const current = get().st.links[command.linkId];
      return current?.delayUs === delayUs && current.lossPct === command.lossPercent;
    });
    if (probe) get().send(probe);
    const before = get().st;
    get().send({ type: "turbo" });
    try {
      await waitForEngine(() => {
        const current = get().st;
        if (current === before || current.mode !== "paused" || (current.time === before.time && current.seq === before.seq)) return false;
        if (!probe) return true;
        const source = current.nodes[probe.node];
        return source?.nextPid > probePid && !source.procs[probePid];
      });
    } catch (error) {
      get().send({ type: "pause" });
      throw error;
    }
    return true;
  }
  function execute(command) {
    if (room === "graphics" && command?.kind === "camera-angle" &&
        Number.isInteger(command.degrees) && Math.abs(command.degrees) <= 360 &&
        window.avCameraConfigure) {
      window.avCameraConfigure(command.degrees);
      return true;
    }
    if (room !== "learning") return false;
    if (command?.kind === "training-step" && id("next-step-button")) {
      id("next-step-button").click();
      return true;
    }
    const key = command?.kind === "training-rate" ? "learningRate"
      : command?.kind === "training-activation" ? "activations" : null;
    const select = key && id(key);
    if (!select || ![...select.options].some((option) => option.value === command.value)) return false;
    select.value = command.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function capture() {
    const values = readers[treeForDatabase ? "structures" : room]?.() || {};
    if (latestErrors.length) values.runtimeErrors = latestErrors;
    // Keep the combined observation within the host limit, even for large scenes.
    // A clipped field explicitly identifies the omitted tail in both languages.
    let remaining = 13500;
    const fields = {};
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) continue;
      const source = typeof value === "string" ? value : JSON.stringify(value);
      const limit = Math.min(remaining, 2500);
      if (limit < 10) break;
      const field =
        source.length > limit ? source.slice(0, limit - 1) + "…" : source;
      fields[key] = field;
      remaining -= JSON.stringify(field).length;
    }
    return fields;
  }
  window.addEventListener("message", (event) => {
    if (
      event.source !== parent ||
      event.origin !== host ||
      event.data?.channel !== "algoverse-room/1"
    )
      return;
    const m = event.data;
    if (practice && m.op === "practice-file" && event.ports.length === 1) {
      const port = event.ports[0];
      void (async () => {
        try {
          const adapter = window.avPracticeAdapter;
          if (!adapter || !["read", "restore"].includes(m.action)) throw Error("Practice workspace unavailable");
          const data = m.action === "read" ? await adapter.read() : await adapter.restore(m.data);
          port.postMessage({ ok: true, data });
        } catch { port.postMessage({ ok: false }); }
        finally { port.close(); }
      })();
      return;
    }
    if (m.op === "guide-clear") { window.avGuideClear?.(); return; }
    if (m.op === "guide" && event.ports.length === 1) {
      const port = event.ports[0];
      try { port.postMessage(window.avGuideRead?.(room, m.target, latestPing) ?? null); }
      catch { port.postMessage(null); }
      finally { port.close(); }
      return;
    }
    if ((m.op === "run" || m.op === "guide-run") && event.ports.length === 1) {
      const port = event.ports[0];
      if (liveBusy) { port.postMessage({ accepted: false }); port.close(); return; }
      liveBusy = true;
      void (async () => {
        try {
          const accepted = m.op === "guide-run" ? readers[room]?.().revision === m.revision && Boolean(m.revision) &&
            (room === "circuits" ? window.avGuideCircuitAct?.(m.target) : room === "networks" && await window.avGuideNetworkAct?.(m.target, latestPing, waitForEngine))
            : room === "circuits" && m.command?.kind === "circuit-run"
            ? runCircuit(m.command, m.revision)
            : room === "networks" && m.command?.kind === "network-run" && await runNetwork(m.command, m.revision);
          if (accepted) {
            liveRunId = crypto.randomUUID();
            liveRunRevision = readers[room]().revision;
          }
          port.postMessage({ accepted, observation: { room, fields: capture() } });
        } catch {
          port.postMessage({ accepted: false });
        } finally {
          liveBusy = false;
          port.close();
        }
      })();
      return;
    }
    if (["snapshot", "control"].includes(m.op) && event.ports.length === 1) {
      const port = event.ports[0];
      try {
        if (m.op === "control") {
          port.postMessage({ accepted: execute(m.command), observation: { room, fields: capture() } });
        } else {
          port.postMessage({ room, fields: capture() });
        }
      } catch {
        port.postMessage({ room, fields: {} });
      } finally {
        port.close();
      }
      return;
    }
    if (m.op === "language" && ["zh", "en"].includes(m.language)) {
      window.avApplyLanguage?.(m.language);
    }
  });
})();
