import { resources } from "../resources.js";
import { labs, esc } from "../common.js";
import { getLocal } from "./state.js";
import { renderStory } from "./story.js";
import { library } from "./library.js";
import { renderLab } from "./lab.js";
const main = document.querySelector("main"),
  search = document.querySelector("#lookup"),
  menu = document.querySelector("#extras"),
  query = document.querySelector("#query"),
  hits = document.querySelector("#hits");
const catalogue = [
  ...resources.map((r) => ({
    name: r.title,
    group: r.kind,
    url: "#/library/" + r.id,
    tags: [r.source, ...r.tags, r.originalTitle],
  })),
  {
    name: "排序",
    group: "课程章节",
    url: "#/library/cs3-sorting",
    tags: ["CS3", "OpenDSA", "Sorting"],
  },
  ...labs.map((l) => ({
    name: l.title,
    group: "实验",
    url: "#/lab/" + l.id,
    tags: [l.source, ...l.tags, ...l.keywords],
  })),
];
function results() {
  const q = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = catalogue.filter((x) =>
    q.every((term) =>
      [x.name, x.group, ...x.tags].join(" ").toLowerCase().includes(term),
    ),
  );
  hits.innerHTML =
    found
      .map(
        (x) =>
          `<a href="${x.url}"><small>${esc(x.group)}</small>${esc(x.name)}</a>`,
      )
      .join("") || "<p>没有找到相关条目。</p>";
}
query.oninput = results;
document.querySelector("#search").onclick = () => {
  query.value = "";
  results();
  search.showModal();
  query.focus();
};
document.querySelector("#menu").onclick = () => menu.showModal();
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
hits.onclick = (e) => {
  if (e.target.closest("a")) search.close();
};
document.querySelector(".skip").onclick = (e) => {
  e.preventDefault();
  main.focus();
};
let release = () => {};
function render() {
  release();
  release = () => {};
  if (search.open) search.close();
  if (menu.open) menu.close();
  const [path, params = ""] = location.hash.slice(1).split("?"),
    [page = "home", id] = path.split("/").filter(Boolean);
  document.body.dataset.page = page;
  const names = { home: "探索", library: "知识馆", lab: "实验室" };
  document.title = (names[page] || "页面") + " · 智算万象";
  document.querySelectorAll("[data-nav]").forEach((a) => {
    if (a.dataset.nav === page) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
  if (page === "home") {
    release = renderStory(main);
    const recent = getLocal("last-read", "");
    if (recent) {
      const a = document.createElement("a");
      a.href = "#/library/" + encodeURIComponent(recent);
      a.textContent = "继续上次阅读";
      main
        .querySelector(".afterfilm>div:last-child")
        .append(document.createElement("br"), a);
    }
  } else if (page === "library") library(main, id || "cs3-course");
  else if (page === "lab")
    release = renderLab(main, id || "join", new URLSearchParams(params));
  else
    main.innerHTML =
      '<div class="leaf"><h1>找不到这一页</h1><a href="#/home">返回探索</a></div>';
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}
window.addEventListener("hashchange", render);
render();
