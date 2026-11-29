import { mountKnowledgeBrowser, contextLink, setReaderContext } from "./knowledge-browser.js";
import { mountSamples } from "./lab-visuals/preview.js";
import { readerImage, resourceFigure } from "./visuals.js";
import { mountGalleryMotion } from "./gallery-motion.js";
import { resources } from "./resources.js";
import {
  esc,
  icon,
  read,
  write,
  notify,
  labs,
  findMatches,
  labCard,
} from "./common.js";
import { workbench } from "./workbench.js";
const main = document.querySelector("#content");
document.querySelector(".skip").onclick = (e) => {
  e.preventDefault();
  main.focus();
};
let libraryQuery = "",
  kind = "",
  tag = "",
  labQuery = "",
  pickedTag = "";
const resultsFor = (q, items, columns) => {
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) =>
    terms.every((term) =>
      columns
        .map((key) => item[key])
        .join(" ")
        .toLowerCase()
        .includes(term),
    ),
  );
};
function resourceRow(r) {
  return `<a class="book-entry" data-resource="${esc(r.id)}" data-gallery-motion data-gallery-link href="#/read/${encodeURIComponent(r.id)}">
    <figure>${resourceFigure(r, "data-gallery-image")}</figure>
    <div class="book-info"><small>${esc(r.source)} <i>/</i> ${esc(r.kind)}</small><strong data-gallery-caption>${esc(r.title)}</strong><p>${esc(r.summary)}</p><span lang="en">${esc(r.originalTitle)}</span></div>
  </a>`;
}
function searchBox(id, placeholder, value = "") {
  return `<label class="searchbox">${icon("search")}<input id="${id}" type="search" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(value)}"></label>`;
}
function knowledge() {
  const kinds = [...new Set(resources.map((r) => r.kind))],
    tags = [...new Set(resources.flatMap((r) => r.tags))];
  main.innerHTML = `<section class="stacks"><div class="wrap">
    <header class="library-title"><div><span class="kicker">OpenDSA <i>/</i> SQLite <i>/</i> SQL.js</span><h1>知识中心</h1></div><p>翻开原课。<br>沿着实现，读到源码。</p></header>
    <div id="knowledge-modes" role="group" aria-label="知识中心浏览方式"></div>
    <section id="curriculum" aria-label="课程选读" hidden></section>
    <section id="local-shelf" aria-label="站内选读"><div class="library-tools">${searchBox("library-search", "搜索书目", libraryQuery)}
      <label>类型<select id="kind"><option value="">全部类型</option>${kinds.map(x => `<option ${kind === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
      <label>主题<select id="tag"><option value="">所有主题</option>${tags.map(x => `<option ${tag === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
    </div><div class="shelf-heading"><h2>资源目录</h2><span id="library-count" aria-live="polite"></span></div>
    <div id="library-list" class="book-shelves"></div></section></div></section>`;
  function list() {
    const items = resultsFor(libraryQuery, resources, [
      "title",
      "source",
      "summary",
      "tags",
      "kind",
    ]).filter(
      (r) => (!kind || r.kind === kind) && (!tag || r.tags.includes(tag)),
    );
    document.querySelector("#library-count").textContent =
      items.length + " 项资源";
    document.querySelector("#library-list").innerHTML =
      items.sort((a,b) => Number(b.kind === "课程") - Number(a.kind === "课程")).map(resourceRow).join("") ||
      '<p class="empty">换个词，再找找。</p>';
  }
  document.querySelector("#library-search").oninput = (e) => {
    libraryQuery = e.target.value;
    list();
  };
  document.querySelector("#kind").onchange = (e) => {
    kind = e.target.value;
    list();
  };
  document.querySelector("#tag").onchange = (e) => {
    tag = e.target.value;
    list();
  };
  list();
  mountKnowledgeBrowser(main);
}
function reader(id) {
  const r = resources.find((x) => x.id === id);
  if (!r) return missing();
  const lab = labs.find((x) => x.id === r.experiment);
  const saved = read("bookmarks", []);
  main.innerHTML = `<article class="paper reader"><div class="wrap"><a class="back" href="#/knowledge">知识中心 / 资源阅读</a><div class="reader-grid"><div><p class="rubric"><span></span>${esc(r.source)}　/　${esc(r.kind)}</p><h1 data-gallery-detail-caption>${esc(r.title)}</h1><p class="reader-lead">${esc(r.summary)}</p><p class="original-title" lang="en">${esc(r.originalTitle)}</p>${contextLink(id)}<hr><h2>阅读导引</h2><div class="text-body">${r.paragraphs.map((x) => `<p>${esc(x)}</p>`).join("")}</div><div class="actions"><a class="btn dark" target="_blank" rel="noopener" href="${esc(r.url)}">阅读原始资料</a>${lab ? `<a class="text-link" href="#/workbench/${lab.id}">进工作台验证</a>` : ""}</div><div class="related-reading"><h2>一起参照</h2>${resources
    .filter(
      (item) =>
        item.id !== id && item.experiment && item.experiment === r.experiment,
    )
    .map(
      (item) =>
        `<a href="#/read/${esc(item.id)}"><small>${esc(item.kind)}</small>${esc(item.title)}</a>`,
    )
    .join(
      "",
    )}</div><h2 class="note-heading">我的笔记</h2><label class="sr" for="reader-notes">我的笔记</label><textarea id="reader-notes" placeholder="记下一个问题">${esc(read("note:" + id, ""))}</textarea><button id="save-note" class="btn outline">保存笔记</button></div><aside class="source-card">${readerImage(r)}<h2>来源档案</h2><dl>${[
    ["项目", r.source],
    ["作者", r.author],
    ["版本", r.version],
    ["许可", r.license],
    ["导引", "平台整理"],
  ]
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
    .join(
      "",
    )}</dl><p class="source-link"><a class="text-link" href="${esc(r.sourceUrl)}" target="_blank" rel="noopener">查看来源版本</a></p><button id="bookmark" class="btn outline" aria-pressed="${saved.includes(id)}">${saved.includes(id) ? "已收藏" : "收藏资料"}</button></aside></div></div></article>`;
  main.querySelector("[data-read-context]")?.addEventListener("click", () => setReaderContext(id));
  document.querySelector("#save-note").onclick = () => {
    if (write("note:" + id, document.querySelector("#reader-notes").value))
      notify("笔记已存于本机");
  };
  document.querySelector("#bookmark").onclick = (e) => {
    const set = new Set(read("bookmarks", []));
    const on = !set.has(id);
    if (on) set.add(id);
    else set.delete(id);
    if (write("bookmarks", [...set])) {
      e.currentTarget.textContent = on ? "已收藏" : "收藏资料";
      e.currentTarget.setAttribute("aria-pressed", on);
    }
  };
}
function experiments() {
  const featured = labs.filter(lab => ["join", "merge"].includes(lab.id));
  const history = labs
    .flatMap((x) => read("runs:" + x.id, []).map((r) => ({ lab: x, run: r })))
    .sort((a, b) =>
      String(b.run.completedAt).localeCompare(String(a.run.completedAt)),
    );
  main.innerHTML = `<section class="lab-floor"><div class="wrap">
    <header class="lab-heading"><h1>实验中心</h1><button class="floor-jump" data-scroll-to="runnable">浏览实验目录</button></header>
    <div class="lab-desk"><form id="idea-form"><label for="idea">想验证什么？</label>
      <textarea id="idea" maxlength="400" placeholder="同键先取右边，会怎样？">${esc(read("idea", ""))}</textarea>
      <button class="desk-submit" type="submit">${icon("sliders-horizontal")}生成实验建议</button></form>
      <aside class="suggestions"><h2>换个角度</h2>${labs.map(x => `<button data-prompt="${x.id}">${esc(x.question)}${icon("plus")}</button>`).join("")}<p>选一个，接着改。</p></aside>
      <div id="matches" aria-live="polite"></div>
    </div></div></section>
    <section class="sample-bench" aria-labelledby="featured-heading"><div class="wrap">
      <div class="sample-head"><h2 id="featured-heading">精选交互实验</h2><button class="floor-jump" data-scroll-to="runnable">查看全部实验</button></div>
      <div id="lab-list" class="instrument-bank"></div>
    </div></section>
    <section class="sample-bench lab-directory" id="runnable" aria-labelledby="directory-heading"><div class="wrap">
    <div class="sample-head"><h2 id="directory-heading">实验资源目录</h2>${searchBox("lab-search", "查找实验", labQuery)}</div>
    <div id="lab-tags" class="chipbar">${["", ...new Set(labs.flatMap(x => x.tags))].map(x => `<button data-tag="${esc(x)}" aria-pressed="${pickedTag === x}">${esc(x || "全部")}</button>`).join("")}</div>
    <p id="lab-count" class="directory-count" role="status"></p><ul id="lab-directory" class="directory-list"></ul>
    <div class="list-heading"><h2>最近运行</h2><small>本机记录</small></div>${
    history
      .slice(0, 4)
      .map(
        (h) =>
          `<a class="history-link" href="#/workbench/${h.lab.id}/history"><strong>${h.lab.title}</strong><span>${esc(new Date(h.run.completedAt).toLocaleString("zh-CN"))}</span></a>`,
      )
      .join("") || '<p class="empty">运行一次，就能在此续看。</p>'
  }</div></section>`;
  const input = main.querySelector("#idea");
  input.oninput = () => {
    write("idea", input.value);
    document.querySelector("#matches").replaceChildren();
  };
  main.querySelectorAll("[data-prompt]").forEach(
    (b) =>
      (b.onclick = () => {
        input.value = labs.find((x) => x.id === b.dataset.prompt).prompt;
        input.dispatchEvent(new Event("input"));
        input.focus();
      }),
  );
  main.querySelector("#idea-form").onsubmit = (e) => {
    e.preventDefault();
    const idea = input.value.trim();
    if (!idea) {
      notify("先写下你的想法");
      input.focus();
      return;
    }
    const items = findMatches(idea);
    const slot = document.querySelector("#matches");
    slot.innerHTML = `<div class="matches"><small>本地模板匹配</small><h2>${items.length ? "建议实验" : "暂缺匹配引擎"}</h2>${items.length ? items.map((x) => `<button class="continue" data-adopt="${x.id}">${icon("flask-conical")}${x.title} · 带入工作台</button>`).join("") : "<p>想法已留在此处。可试试其他问题。</p>"}</div>`;
    slot.querySelectorAll("[data-adopt]").forEach(
      (b) =>
        (b.onclick = () => {
          write("question:" + b.dataset.adopt, idea);
          location.hash = "/workbench/" + b.dataset.adopt;
        }),
    );
  };
  function list() {
    const found = resultsFor(labQuery, labs, [
      "title",
      "source",
      "question",
      "kind",
      "tags",
    ]).filter((x) => !pickedTag || x.tags.includes(pickedTag));
    main.querySelector("#lab-count").textContent = `${found.length} 项实验`;
    main.querySelector("#lab-directory").innerHTML = found.map(lab => `
      <li><a href="#/workbench/${encodeURIComponent(lab.id)}">
        <span><strong>${esc(lab.title)}</strong><small>${esc(lab.question)}</small></span>
        <span class="directory-kind">${esc(lab.kind)}</span>
        <span class="directory-cta">打开工作台</span>
      </a></li>`).join("") || '<li class="empty">没有匹配的实验。</li>';
  }
  main.querySelector("#lab-search").oninput = (e) => {
    labQuery = e.target.value;
    list();
  };
  main.querySelectorAll("[data-tag]").forEach(
    (b) =>
      (b.onclick = () => {
        pickedTag = b.dataset.tag;
        main
          .querySelectorAll("[data-tag]")
          .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        list();
      }),
  );
  mountSamples(main.querySelector("#lab-list"), featured);
  list();
}
function missing() {
  main.innerHTML =
    '<div class="wrap missing"><h1>找不到这一页</h1><a class="btn gold" href="#/">回到探索首页</a></div>';
}
const menu = document.querySelector("#menu"),
  menuBtn = document.querySelector("#nav-menu"),
  dialog = document.querySelector("#search-dialog");
function closeMenu() {
  menu.hidden = true;
  menuBtn.setAttribute("aria-expanded", "false");
}
menuBtn.onclick = () => {
  menu.hidden = !menu.hidden;
  menuBtn.setAttribute("aria-expanded", String(!menu.hidden));
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenu();
});
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target) && !menuBtn.contains(e.target)) closeMenu();
});
const field = document.querySelector("#global-query"),
  searchResults = document.querySelector("#search-results");
function globalResults() {
  const q = field.value;
  const rs = resultsFor(q, resources, [
    "title",
    "source",
    "summary",
    "tags",
    "kind",
  ]);
  const ls = resultsFor(q, labs, [
    "title",
    "question",
    "source",
    "tags",
    "kind",
  ]);
  searchResults.innerHTML =
    (ls.length ? "<h3>实验</h3>" + ls.map(labCard).join("") : "") +
      (rs.length ? "<h3>资源</h3>" + rs.map(resourceRow).join("") : "") ||
    "<p>没有匹配结果。</p>";
}
field.oninput = globalResults;
document.querySelector("#open-search").onclick = () => {
  closeMenu();
  field.value = "";
  globalResults();
  dialog.showModal();
  field.focus();
};
document.querySelector("#close-search").onclick = () => dialog.close();
searchResults.onclick = (e) => {
  if (e.target.closest("a")) dialog.close();
};
let dispose = () => {};
function render() {
  dispose();
  dispose = () => {};
  closeMenu();
  document.querySelector("#notice").classList.remove("show");
  if (dialog.open) dialog.close();
  const [route, id, tab] = location.hash.replace(/^#\/?/, "").split("/");
  const page = route || "home";
  const titles = {
    home: "探索首页",
    knowledge: "知识中心",
    read: "资源阅读",
    experiments: "实验中心",
    workbench: "实验工作台",
  };
  document.title = (titles[page] || "未找到") + " · 智算万象";
  document.body.dataset.page = page;
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const selected =
      a.dataset.nav ===
      ({ read: "knowledge", workbench: "experiments" }[page] || page);
    if (selected) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (page === "home") {
    location.replace(new URL("./cinema/", location.href));
    return;
  } else if (page === "knowledge") knowledge();
  else if (page === "experiments") experiments();
  else if (page === "read") reader(id);
  else if (page === "workbench" && labs.some((x) => x.id === id))
    dispose = workbench(
      main,
      labs.find((x) => x.id === id),
      tab,
    );
  else missing();
  const leavePage = dispose;
  const leaveGallery = mountGalleryMotion(main);
  dispose = () => {
    leaveGallery();
    leavePage();
  };
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}
main.addEventListener("click", (event) => {
  const action = event.target.closest("[data-scroll-to]");
  if (!action) return;
  const target = document.getElementById(action.dataset.scrollTo);
  if (!target) return;
  target.scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
});
window.addEventListener("hashchange", () => {
  if (
    !document.documentElement.dataset.routeMotion &&
    document.startViewTransition &&
    !matchMedia("(prefers-reduced-motion:reduce)").matches
  )
    document.startViewTransition(render);
  else render();
});
menu.onclick = closeMenu;
render();
