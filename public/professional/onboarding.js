// Optional, read-only guidance inside the two sandboxed native tools.
(() => {
  const ids = new WeakMap();
  let nextId = 0;
  let frames = [];
  // Some compositors send a canvas pointer event through the parent guide.
  // Suppress drawing there and return the real tap to that guide only.
  if (location.pathname.includes("/circuits/") && parent !== window) {
    let cover, pressed;
    window.addEventListener("message", event => {
      if (event.source === parent && event.origin === location.origin && event.data?.type === "av-guide-cover") {
        cover = event.data.rect;
        if (!cover) pressed = undefined;
      }
    });
    for (const type of ["pointerdown","pointerup","mousedown","mouseup","click","dblclick"]) {
      window.addEventListener(type, event => {
        if (!event.isTrusted || event.button !== 0 || !cover) return;
        const {left, right, top, bottom} = cover;
        const x = event.clientX, y = event.clientY;
        if (x < left || x > right || y < top || y > bottom) { pressed = undefined; return; }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (type === "pointerdown") pressed = event.pointerId;
        if (type === "pointerup" && pressed === event.pointerId) {
          pressed = undefined;
          parent.postMessage({type:"av-guide-tap", x, y}, location.origin);
        }
      }, true);
    }
  }
  const canvas = () => document.querySelector("#simulationArea, [data-testid=canvas]");
  const field = (id) => document.querySelector(`[data-testid="${id}"]`);
  const visible = (element) => element && element.getClientRects().length && getComputedStyle(element).visibility !== "hidden";

  function hide() {
    for (const frame of frames) frame.remove();
    frames = [];
  }

  function paint(boxes) {
    const marks = boxes.filter((box) => box && box.width > 0 && box.height > 0 && box.left < innerWidth && box.top < innerHeight && box.left + box.width > 0 && box.top + box.height > 0);
    while (frames.length > marks.length) frames.pop().remove();
    for (let i = 0; i < marks.length; i++) {
      const box = marks[i];
      if (!frames[i]) {
        const mark = document.createElement("div");
        mark.dataset.nativeGuideMark = "";
        mark.setAttribute("aria-hidden", "true");
        document.body.append(mark);
        frames.push(mark);
      }
      const frame = frames[i];
      frame.dataset.target = box.target;
      Object.assign(frame.style, {
        position: "fixed", zIndex: 2147483000, pointerEvents: "none", boxSizing: "border-box",
        left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
        border: "1.5px solid #bca581", borderRadius: box.round ? "50%" : "4px",
        boxShadow: "0 0 0 1px #1a1610",
      });
    }
    return marks.map(({ left, top, width, height }) => ({ left, top, width, height }));
  }

  function control(element, target) {
    if (!visible(element)) return;
    const { left, top, width, height } = element.getBoundingClientRect();
    return { left, top, width, height, target };
  }

  function point(x, y, size, target) {
    const element = canvas();
    if (!element || ![x, y].every(Number.isFinite)) return;
    const { left, top, width, height } = element.getBoundingClientRect();
    if (x < 0 || y < 0 || x > width || y > height) return;
    return { left: left + x - size / 2, top: top + y - size / 2, width: size, height: size, round: true, target };
  }

  function identifier(part) {
    if (!ids.has(part)) ids.set(part, ++nextId);
    return ids.get(part);
  }

  function circuitPoint(scope, item, size, name) {
    if (!item) return;
    const x = typeof item.absX === "function" ? item.absX() : item.x;
    const y = typeof item.absY === "function" ? item.absY() : item.y;
    return point(x * scope.scale + scope.ox, y * scope.scale + scope.oy, size, name);
  }

  function connected(start, finish) {
    if (!start || !finish) return false;
    const pending = [start];
    const seen = new Set(pending);
    for (let index = 0; index < pending.length && index < 5000; index++) {
      const node = pending[index];
      if (node === finish) return true;
      for (const neighbor of node.connections ?? []) {
        if (!seen.has(neighbor)) { seen.add(neighbor); pending.push(neighbor); }
      }
    }
    return false;
  }

  function circuit(target) {
    const scope = window.globalScope;
    const activity = new URLSearchParams(location.search).get("activity");
    const ready = Boolean(scope && canvas() && (!activity || document.body?.dataset.courseProject === activity));
    const inputs = (scope?.Input ?? []).slice(-120);
    const outputs = (scope?.Output ?? []).slice(-120);
    const input = inputs.find((part) => identifier(part) === target.input);
    const output = outputs.find((part) => identifier(part) === target.output);
    const from = input?.nodeList?.[0];
    const to = output?.nodeList?.[0];
    const joined = connected(from, to);
    const serialize = (part) => ({ id: identifier(part), value: Number.isFinite(part.state) ? part.state : part.nodeList?.[0]?.value });
    let marks = [];
    const highlight = target.highlight ?? target.step;
    if (ready && (highlight === "input" || highlight === "output")) {
      const label = highlight === "input" ? "Input" : "Output";
      const section = [...document.querySelectorAll("button.v-expansion-panel-title")].find((button) => [label, label === "Input" ? "输入" : "输出"].includes(button.textContent.trim()));
      const expanded = section?.getAttribute("aria-expanded") === "true";
      const part = expanded && control(document.getElementById(label), "palette");
      marks = [part || control(section, "palette"), control(canvas(), "canvas")];
    } else if (ready && highlight === "wire") {
      marks = [circuitPoint(scope, from, 23, "from"), circuitPoint(scope, to, 23, "to")];
    } else if (ready && (highlight === "signal" || highlight === "verify")) {
      marks = [circuitPoint(scope, input, 39, "input"), circuitPoint(scope, output, 39, "output")];
    }
    const anchors = paint(marks);
    return { room: "circuits", ready, inputs: inputs.map(serialize), outputs: outputs.map(serialize), connected: joined, anchors,
      error: target.step === "wire" && !joined && from?.connections?.length && to?.connections?.length ? "differentWire" : undefined };
  }

  function network(target, latestPing) {
    const simulator = window.__netsim?.get();
    const state = simulator?.st;
    const devices = Object.values(state?.nodes ?? {});
    const desktop = devices.find((node) => node.id === target.node && node.type === "host");
    const receiver = devices.find((node) => node.name === "PC-B" && node.type === "host");
    const bridge = devices.find((node) => node.name === "Switch1" && node.type === "switch");
    const linked = Boolean(desktop && bridge && Object.values(state.links).some((link) => [link.a.node, link.b.node].includes(desktop.id) && [link.a.node, link.b.node].includes(bridge.id)));
    const occupied = new Set(devices.filter((node) => node !== desktop).flatMap((node) => node.ifaces?.map((iface) => iface.ip >>> 0) ?? []));
    const addressBase = 0xc0a80100;
    let last = 30;
    while (last < 254 && occupied.has(addressBase + last)) last++;
    const suggestedIp = `192.168.1.${last}`;
    const addressed = Boolean(desktop?.ifaces?.some((iface) => (iface.ip >>> 0) === addressBase + last && (iface.mask >>> 0) === 0xffffff00 && iface.up && iface.linkId !== null));
    const viewing = Boolean(desktop && simulator.popupNode === desktop.id && simulator.popupTab === "terminal" && visible(field("terminal-out")));
    const config = desktop && simulator.popupNode === desktop.id && simulator.popupTab === "config";
    const popup = simulator?.popupNode != null || simulator?.popupLink != null;
    const pending = Object.values(desktop?.procs ?? {}).some((proc) => proc.kind === "ping" && proc.targetStr === "192.168.1.20");
    const probe = desktop && latestPing(desktop);
    const result = probe?.target === "192.168.1.20" ? probe : undefined;
    const ready = Boolean(state && canvas() && bridge && receiver);
    const mark = (id) => control(field(id), id);
    const markDevice = (node) => node && point(node.x, node.y, 62, "device");
    let marks = [];
    if (ready) {
      switch (target.highlight ?? target.step) {
        case "device":
          marks = popup ? [mark("popup-close")] : simulator.tool.kind === "place" ? [control(canvas(), "canvas")] : [mark("place-desktop") ?? mark("rail-devices") ?? mark("panel-head-devices")];
          break;
        case "link":
          marks = popup ? [mark("popup-close")] : simulator.tool.kind === "connect" ? [markDevice(simulator.connectFrom === desktop?.id ? bridge : desktop)] : [mark("tool-connect") ?? mark("rail-tools")];
          break;
        case "address":
          marks = config ? [mark("ip-eth0"), mark("prefix-eth0"), mark("apply-eth0")] : popup ? [mark(simulator.popupNode === desktop?.id ? "tab-config" : "popup-close")] : [mark("tool-select"), markDevice(desktop)];
          break;
        case "send":
          marks = viewing ? [mark("terminal-in")] : popup ? [mark(simulator.popupNode === desktop?.id ? "tab-terminal" : "popup-close")] : [markDevice(desktop)];
          break;
        case "receive":
          marks = result?.received ? viewing ? [mark("terminal-out")] : popup ? [mark(simulator.popupNode === desktop?.id ? "tab-terminal" : "popup-close")] : [markDevice(desktop)]
            : pending ? [mark(popup ? "popup-close" : "btn-turbo")] : viewing ? [mark("terminal-in")] : popup ? [mark("tab-terminal")] : [markDevice(desktop)];
          break;
      }
    }
    const anchors = paint(marks);
    return { room: "networks", ready, nodes: devices.filter((node) => node.type === "host").slice(0, 100).map((node) => node.id), linked, addressed, pending, viewing, suggestedIp, anchors,
      invalidAddress: Boolean(config && (field("ip-eth0")?.classList.contains("invalid") || field("prefix-eth0")?.classList.contains("invalid") || (!addressed && desktop.ifaces?.some((iface) => iface.ip != null)))),
      error: simulator?.error?.slice(0, 200) || (viewing && desktop.terminal?.slice(-1).some((line) => /unknown command|invalid address|unreachable/i.test(line)) ? "badCommand" : undefined), probe: result };
  }

  window.avGuideClear = hide;
  window.avGuideCircuitAct = (target) => {
    const scope = window.globalScope;
    if (!scope || !canvas()) return false;
    const input = (scope.Input ?? []).find((part) => identifier(part) === target.input);
    const output = (scope.Output ?? []).find((part) => identifier(part) === target.output);
    if (target.step === "input" || target.step === "output") {
      if (target.step === "output" && !input) return false;
      const view = canvas().getBoundingClientRect();
      const grid = (point) => Math.round(point / 10) * 10;
      const scale = scope.scale || 1;
      const visibleX = (fraction) => grid((view.width * fraction - scope.ox) / scale);
      const visibleY = (fraction) => grid((view.height * fraction - scope.oy) / scale);
      const nodes = scope.allNodes ?? [];
      const xs = target.step === "input" ? [.28, .36, .42] : [.66, .75, .84];
      for (const preview of [.76, .84, .66, .9]) {
        for (const col of xs) {
          const x = visibleX(col);
          const y = target.step === "output" && preview === .76 ? input.y : visibleY(preview);
          if (nodes.some((node) => Math.hypot(node.absX() - x, node.absY() - y) < 48)) continue;
          return window.avGuideCircuitCreate?.(target.step, x, y) === true;
        }
      }
      return false;
    }
    if (!input || !output) return false;
    const from = input.nodeList?.[0], to = output.nodeList?.[0];
    if (!from || !to || from.bitWidth !== 1 || to.bitWidth !== 1) return false;
    if (target.step === "wire") {
      if (connected(from, to)) return true;
      if (from.connections.length || to.connections.length) return false;
      if (from.absX() === to.absX() || from.absY() === to.absY()) from.connect(to);
      else {
        const elbow = new from.constructor(to.absX(), from.absY(), 2, scope.root);
        from.connect(elbow); elbow.connect(to);
      }
      window.avCircuitRun?.();
      return connected(from, to);
    }
    if ((target.step === "signal" || target.step === "verify") && connected(from, to)) {
      input.state = input.state === 0 ? 1 : 0;
      window.avCircuitRun?.();
      return input.state === output.state;
    }
    return false;
  };

  window.avGuideNetworkAct = async (target, latestPing, wait) => {
    const get = window.__netsim?.get;
    const active = get?.();
    const state = active?.st;
    if (!state || state.scenario?.id !== "gs-first-ping" || state.mode !== "paused") return false;
    const devices = Object.values(state.nodes);
    const sw = devices.find((node) => node.type === "switch" && node.name === "Switch1");
    const desktop = state.nodes[target.node];
    if (!sw || !devices.some((node) => node.name === "PC-B" && node.ifaces?.some((iface) => (iface.ip >>> 0) === 0xc0a80114))) return false;
    if (target.step === "device") {
      const pane = canvas()?.getBoundingClientRect();
      if (!pane) return false;
      const positions = [[.25, .73], [.42, .77], [.26, .5], [.51, .69]];
      const room = positions.map(([x, y]) => [Math.round(pane.width * x), Math.round(pane.height * y)])
        .find(([x, y]) => !devices.some((node) => Math.hypot(node.x - x, node.y - y) < 84));
      if (!room) return false;
      active.send({ type: "addNode", nodeType: "host", kind: "desktop", x: room[0], y: room[1] });
      await wait(() => Object.keys(get().st.nodes).length > devices.length);
      return true;
    }
    if (desktop?.type !== "host" || desktop.name === "PC-A" || desktop.name === "PC-B") return false;
    const data = network({ ...target, highlight: "clear" }, latestPing);
    const linked = () => Object.values(get().st.links).some(({a,b}) => [a.node,b.node].includes(desktop.id) && [a.node,b.node].includes(sw.id));
    if (target.step === "link") {
      const a = desktop.ifaces.findIndex((port) => port.linkId == null);
      const b = sw.ports.findIndex((port) => port.linkId == null);
      if (a < 0 || b < 0) return false;
      active.send({ type: "connect", a: desktop.id, aIface: a, b: sw.id, bIface: b });
      await wait(linked);
    } else if (target.step === "address" && data.linked) {
      active.send({ type: "setIface", node: desktop.id, iface: "eth0", ip: data.suggestedIp, prefix: 24, up: true });
      await wait(() => network({ ...target, highlight: "clear" }, latestPing).addressed);
    } else if (target.step === "send" && data.addressed && !data.pending) {
      active.openNode(desktop.id, "terminal");
      active.send({ type: "runCmd", node: desktop.id, line: "ping -c 2 192.168.1.20" });
      await wait(() => Object.values(get().st.nodes[desktop.id]?.procs ?? {}).some((proc) => proc.kind === "ping" && proc.targetStr === "192.168.1.20"));
    } else if (target.step === "receive" && data.addressed && (data.pending || data.probe?.received)) {
      if (data.pending) active.send({ type: "turbo" });
      active.openNode(desktop.id, "terminal");
      await wait(() => get().st.mode === "paused" && latestPing(get().st.nodes[desktop.id])?.target === "192.168.1.20");
    } else return false;
    return true;
  };

  window.avGuideRead = (room, target, latestPing) => {
    if (!document.body) return null;
    return room === "circuits" ? circuit(target) : room === "networks" ? network(target, latestPing) : null;
  };
})();
