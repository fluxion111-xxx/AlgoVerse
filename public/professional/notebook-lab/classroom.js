(() => {
  const root = new URL("../", location.href);
  window.avCreateNotebookWorker = (module) => {
    if (module.origin !== root.origin || !module.pathname.startsWith(root.pathname + "extensions/")) {
      throw new Error("The notebook kernel must be loaded from the installed classroom bundle");
    }

    // Chromium accepts a classic blob Worker in this opaque frame. Queue the
    // first Comlink requests until the upstream kernel module registers its listener.
    const source = `
      const pending = [];
      function hold(event) {
        event.stopImmediatePropagation();
        pending.push(new MessageEvent("message", { data: event.data, ports: event.ports }));
      }
      self.addEventListener("message", hold, true);
      import(${JSON.stringify(module.href)}).then(() => {
        self.removeEventListener("message", hold, true);
        for (const event of pending) self.dispatchEvent(event);
      }).catch((error) => { throw error; });
    `;
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    const worker = new Worker(url);
    const release = () => URL.revokeObjectURL(url);
    worker.addEventListener("message", release, { once: true });
    worker.addEventListener("error", (event) => {
      release();
      document.body.dataset.kernelError = event.message || "Worker load failed";
    }, { once: true });
    return worker;
  };

  window.avNotebookState = () => {
    const tab = document.querySelector('.jp-mod-active[role="tab"][data-type="document-title"]');
    const panel = tab && document.getElementById(tab.dataset.id);
    const notebook = panel?.querySelector(".jp-Notebook");
    const outputs = notebook?.querySelectorAll(".jp-OutputArea-output pre");
    return {
      status: document.body?.dataset.kernelError ? "kernel error" : notebook ? "ready" : "loading",
      notebook: notebook ? tab.querySelector(".lm-TabBar-tabLabel")?.textContent : undefined,
      cellCount: notebook?.querySelectorAll(".jp-Cell").length,
      lastOutput: outputs?.length ? outputs[outputs.length - 1].textContent : undefined,
    };
  };
})();
