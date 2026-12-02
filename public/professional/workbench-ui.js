// Decorations stay outside simulator state and invoke the original controls.
(() => {
  const engine = document.documentElement.dataset.workbenchEngine;
  let language = new URLSearchParams(location.search).get("avlang");
  let refreshNetworkMenu;
  const name = ([zh, en]) => language === "en" ? en : zh;
  const labels = {
    circuits: [
      ["#quick-btn-save", "保存工程", "Save project"],
      ["#quick-btn-delete", "删除选中项", "Delete selection"],
      ["#quick-btn-download", "下载工程", "Download project"],
      ["#quick-btn-zoom-fit", "适应画布", "Fit canvas"],
      ["#quick-btn-undo", "撤销", "Undo"], ["#quick-btn-redo", "重做", "Redo"],
      ["#quick-btn-view", "切换画布视图", "Toggle canvas view"],
      ["#zoom-slider-decrement", "缩小", "Zoom out"], ["#zoom-slider-increment", "放大", "Zoom in"],
      ["#tabsbar-toggle", "切换电路标签栏", "Toggle circuit tabs"],
    ],
    events: [["#time-button", "播放或暂停", "Play or pause"], [".modal-header .close", "关闭窗口", "Close dialog"]],
    systems: [["#playBtn", "播放或暂停", "Play or pause"], ["#resetBtn", "重置时间轴", "Reset timeline"], [".row-remove", "移除此进程", "Remove process"]],
    structures: [
      ["#generalAnimationControls input:is([value='⏮'],[value='⏴'],[value='⏯'],[value='⏯︎'],[value='⏵'],[value='⏭'])", "控制动画", "Animation playback"],
    ],
  }[engine] ?? [];
  const playbackLabels = new Map([
    ["⏮", ["跳到开头", "Skip back"]], ["⏴", ["后退一步", "Step back"]],
    ["⏯", ["播放或暂停", "Play or pause"]], ["⏯︎", ["播放或暂停", "Play or pause"]],
    ["⏵", ["前进一步", "Step forward"]], ["⏭", ["跳到结尾", "Skip forward"]],
  ]);
  function updateLabels() {
    for (const [selector, zh, en] of labels) {
      for (const control of document.querySelectorAll(selector)) {
        const label = name(playbackLabels.get(control.value) ?? [zh, en]);
        if (control.title !== label) control.title = label;
        if (control.getAttribute("aria-label") !== label) control.setAttribute("aria-label", label);
      }
    }
  }

  function installNetworkMenu() {
    const groups = [
      ["btn-save", "保存拓扑", "Save topology"], ["btn-load", "加载拓扑", "Load topology"],
      ["btn-restart", "重新开始仿真", "Restart simulation"],
    ];
    const bar = document.querySelector(".topbar:has([data-testid='btn-turbo'])");
    if (!bar || bar.querySelector(".av-native-more")) return;
    const original = (id) => bar.querySelector(`[data-testid="${id}"]`);
    if (!groups.every(([id]) => original(id))) return;
    const menu = document.createElement("details");
    menu.className = "av-native-more";
    const summary = document.createElement("summary");
    // Lucide ellipsis from Iconify (ISC license).
    summary.innerHTML = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.65"/><circle cx="12" cy="12" r="1.65"/><circle cx="19" cy="12" r="1.65"/></svg>';
    const list = document.createElement("div");
    menu.append(summary, list);
    const entries = groups.map(([id, zh, en]) => {
      const control = document.createElement("button");
      control.type = "button";
      control.dataset.workbenchAction = id;
      control.addEventListener("click", () => {
        const button = original(id);
        if (!button || button.disabled) return;
        menu.open = false;
        summary.focus();
        button.click();
      });
      list.append(control);
      return { id, control, label: [zh, en] };
    });
    function sync() {
      const label = name(["更多操作", "More actions"]);
      summary.title = label;
      summary.setAttribute("aria-label", label);
      entries.forEach(({ id, control, label }) => {
        const caption = name(label);
        if (control.textContent !== caption) control.textContent = caption;
        control.disabled = original(id)?.disabled ?? true;
      });
    }
    function dismiss(event) {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    }
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.open) { menu.open = false; summary.focus(); }
    });
    menu.addEventListener("toggle", sync);
    document.addEventListener("pointerdown", dismiss);
    refreshNetworkMenu = sync;
    sync();
    bar.append(menu);
  }

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (event.source !== parent || event.origin !== location.origin || data?.channel !== "algoverse-room/1" || data.op !== "language" || !["zh", "en"].includes(data.language)) return;
    language = data.language;
    updateLabels();
    refreshNetworkMenu?.();
  });
  function start() {
    updateLabels();
    if (labels.length) {
      let scheduled = false;
      new MutationObserver(() => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => { scheduled = false; updateLabels(); });
      }).observe(document.body, { subtree: true, childList: true });
    }
    if (engine === "networks") {
      installNetworkMenu();
      if (!document.querySelector(".av-native-more")) {
        const wait = new MutationObserver(() => {
          installNetworkMenu();
          if (document.querySelector(".av-native-more")) wait.disconnect();
        });
        wait.observe(document.getElementById("root"), { childList: true, subtree: true });
      }
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
