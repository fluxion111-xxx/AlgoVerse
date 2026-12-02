// The embedding site requests observations or a bounded, room-specific operation.
(() => {
  const path = location.pathname.split("/")[2];
  const room = { "camera-lab": "graphics", "training-lab": "learning", "notebook-lab": "programming" }[path] ?? path;
  const host = new URL(location.href).origin;
  const id = (key) => document.getElementById(key);
  const text = (selector) =>
    document.querySelector(selector)?.textContent?.trim();
  const value = (key) => id(key)?.value;
  const shown = (element) => !!element?.getClientRects().length;
  const latestErrors = [];
  window.addEventListener("error", (e) => {
    if (e.message) {
      latestErrors.push(e.message.slice(0, 300));
      if (latestErrors.length > 3) latestErrors.shift();
    }
  });
  const readers = {
    programming() {
      return window.avNotebookState?.() ?? { status: "loading" };
    },
    circuits() {
      const scope = window.globalScope;
      if (!scope) return {};
      const elements = Object.entries(scope).filter(
        ([key, items]) =>
          /^[A-Z]/.test(key) && Array.isArray(items) && items.length,
      );
      return {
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
        settings: location.hash.slice(1, 1000),
      };
    },
    graphics() {
      return window.avCameraState?.() ?? { status: document.body?.dataset.webgl ?? "loading" };
    },
    git() {
      return {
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
        servers: s.servers.map((n) => ({
          id: n.id,
          role: n.state,
          term: n.term,
          votedFor: n.votedFor,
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
      return {
        code: m.getValue().slice(0, 2500),
        status: parsed ? text("#info") : "pending parse",
        tokens: valid ? value("tokens")?.slice(0, 1100) : undefined,
        syntax: valid ? value("syntax")?.slice(0, 1400) : undefined,
        options: ["range", "loc", "comment"].filter((k) => id(k)?.checked),
      };
    },
    structures() {
      const a = window.currentAlgorithm;
      if (!a) return { algorithm: value("algorithmSelector") };
      const nodes = [];
      const visit = (n) => {
        if (!n || nodes.length >= 40 || n.data == null) return;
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
          a.setData?.slice(0, 40),
        inputs: Array.from(
          document.querySelectorAll(
            "#algorithmSpecificControls input[type=text]",
          ),
          (x) => x.value,
        ),
        commands: a.commands?.slice(-8).map((v) => String(v).slice(0, 140)),
        animation: text("#GeneralAnimationControls .status"),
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
      return {
        scenario: st.scenario?.id,
        checks: st.scenario?.results,
        time: st.time,
        mode: st.mode,
        nodes: Object.values(st.nodes)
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
    const values = readers[room]?.() || {};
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
