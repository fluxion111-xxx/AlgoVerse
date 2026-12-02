(() => {
  const path = location.pathname.split("/")[2];
  const room = path === "training-lab" ? "learning" : path;
  let lang =
    new URLSearchParams(location.search).get("avlang") === "en" ? "en" : "zh";
  const dictionaries = [
    "circuits",
    "compiler",
    "events",
    "graphics",
    "learning",
    "networks",
    "structures",
    "systems",
  ];
  const normalize = (s) => s.trim().replace(/\s+/g, " ");
  let strings = {},
    english = {},
    ready = false;
  const originals = new WeakMap();
  const excluded =
    "script,style,noscript,pre,code,kbd,samp,textarea,[contenteditable=true],.monaco-editor,.cm-editor,#syntaxtree,#terminal-out,.term,.terminal,.copyright,.jqtree-tree,.lab-notes,.gantt-bar,.outliner,#commandLineHistory,[data-testid=terminal-out],[data-testid=event-log],[data-testid=packet-list],#statsBody,#ganttTrack,#legend .process-name";
  function translate(s) {
    if (Object.hasOwn(strings, s)) return strings[s];
    let match;
    if (
      room === "systems" &&
      (match = /^(t=\d+) · (IDLE|DONE|RUNNING)(.*)$/.exec(s))
    )
      return (
        match[1] +
        " · " +
        { IDLE: "空闲", DONE: "完成", RUNNING: "运行中" }[match[2]] +
        match[3]
      );
    if (room === "events" && (match = /^Server (\d+)$/.exec(s)))
      return "节点 " + match[1];
    if (room === "learning" && (match = /^(\d+) neurons?$/.exec(s)))
      return match[1] + " 个神经元";
    if (
      room === "compiler" &&
      (match = /^(?:Error: )?Line (\d+): (.+)$/.exec(s))
    ) {
      const reason = match[2];
      const token = /^Unexpected token (.+)$/.exec(reason);
      return (
        "第 " +
        match[1] +
        " 行：" +
        (strings[reason] || (token ? "出现意外词元 " + token[1] : reason))
      );
    }
    return undefined;
  }
  if (room === "structures")
    window.avAnimationText = (label) => {
      if (lang !== "zh" || typeof label !== "string") return label;
      const term = label.trim();
      if (Object.hasOwn(strings, term)) return strings[term];
      let match =
        /^(.+?): (Look into|Inserting element as) (left|right) child$/.exec(
          term,
        );
      if (match)
        return (
          match[1] +
          "：" +
          (match[2] === "Look into" ? "查找" : "插入为") +
          (match[3] === "left" ? "左" : "右") +
          "子节点"
        );
      match = /^Node (.+) is a leaf: We can delete it$/.exec(term);
      if (match) return "节点 " + match[1] + " 是叶子，可以删除";
      return label;
    };
  function render(el) {
    if (!ready || !el || !(el instanceof Element) || el.closest(excluded))
      return;
    if (el.tagName === "OPTION" && !el.hasAttribute("value"))
      el.value = el.text;
    for (const n of el.childNodes)
      if (n.nodeType === Node.TEXT_NODE && n.data.trim())
        apply(n, "text", n.data, (v) => {
          n.data = v;
        });
    for (const key of [
      "title",
      "aria-label",
      "placeholder",
      "alt",
      ...(el.matches("input[type=button],input[type=submit]") ? ["value"] : []),
    ]) {
      const s = el.getAttribute(key);
      if (s) apply(el, key, s, (v) => el.setAttribute(key, v));
    }
  }
  function apply(node, key, current, write) {
    let memo = originals.get(node);
    if (!memo) {
      memo = {};
      originals.set(node, memo);
    }
    const prev = memo[key];
    const original = prev?.out === current ? prev.original : current;
    const norm = normalize(original);
    const translated = lang === "zh" ? translate(norm) : english[norm];
    const out = translated
      ? original.replace(original.trim(), () => translated)
      : original;
    memo[key] = { original, out };
    if (out !== current) write(out);
  }
  function scan(root) {
    if (!root || !ready) return;
    render(root);
    const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) =>
        n.matches(excluded)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
    while (it.nextNode()) render(it.currentNode);
  }
  let scheduled = 0;
  const changed = new Set();
  function watch() {
    if (!document.body) return;
    scan(document.body);
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "childList") {
          for (const n of r.addedNodes)
            changed.add(n.nodeType === 3 ? n.parentElement : n);
        } else
          changed.add(
            r.target.nodeType === 3 ? r.target.parentElement : r.target,
          );
      }
      if (!scheduled)
        scheduled = requestAnimationFrame(() => {
          scheduled = 0;
          for (const el of changed)
            if (
              el instanceof Element &&
              el.isConnected &&
              !el.closest(excluded)
            )
              scan(el);
          changed.clear();
        });
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["title", "placeholder", "aria-label", "value"],
    });
  }
  window.avApplyLanguage = (next) => {
    const different = lang !== next;
    lang = next;
    window.avLanguage = lang;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    if (
      room === "git" &&
      window.LocaleActions &&
      window.LocaleStore.getLocale() !== (lang === "en" ? "en_US" : "zh_CN")
    )
      window.LocaleActions.changeLocale(lang === "en" ? "en_US" : "zh_CN");
    if (different || room === "circuits")
      window.dispatchEvent(new CustomEvent("av-language", { detail: lang }));
    if (ready) scan(document.body);
  };
  window.avLanguage = lang;
  if (dictionaries.includes(room)) {
    fetch("/professional/locale/" + room + ".json", { credentials: "omit" })
      .then((r) => {
        if (!r.ok) throw Error("Missing locale: " + room);
        return r.json();
      })
      .then((data) => {
        strings = data;
        // Three.js uses its own bilingual string table. Existing mounted menu labels
        // can start in either language; newly created controls use the native locale.
        if (room === "graphics")
          for (const [en, zh] of Object.entries(strings)) english[zh] ??= en;
        ready = true;
        if (document.readyState === "loading")
          document.addEventListener("DOMContentLoaded", watch, { once: true });
        else watch();
      });
  }
})();
