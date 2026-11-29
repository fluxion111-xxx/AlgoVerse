import { labFigure } from "./visuals.js";
const escapeMap = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => escapeMap[ch]);
}
function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="./assets/icons.svg#${name}"></use></svg>`;
}
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("av-design-v2:" + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem("av-design-v2:" + key, JSON.stringify(value));
    return true;
  } catch {
    notify("设备存储不可用");
    return false;
  }
}
let notifyTimer;
function notify(message) {
  const el = document.querySelector("#notice");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => el.classList.remove("show"), 2600);
}
const labs = [
  {
    id: "join",
    engineId: "sql-join",
    keywords: [
      "sql",
      "join",
      "where",
      "数据库",
      "连接",
      "行数",
      "条件",
      "空值",
      "null",
      "成绩",
      "分数",
    ],
    title: "左连接，谁留下？",
    question: "挪个条件，会少几行？",
    kind: "SQL 实验",
    source: "SQL.js",
    tags: ["数据库", "关系运算"],
    image: "lab",
    resource: "outer-join",
    prompt: "把条件移到 WHERE，还剩几行？",
  },
  {
    id: "merge",
    engineId: "stable-merge",
    keywords: ["排序", "归并", "稳定", "同键", "相等", "merge", "顺序"],
    title: "相同的数，谁先走？",
    question: "同键先取谁才稳定？",
    kind: "算法实验",
    source: "归并排序",
    tags: ["算法", "数据结构"],
    image: "optics",
    resource: "merge-concepts",
    prompt: "相等时先取右边，顺序会变吗？",
  },
];
function findMatches(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return labs.filter((lab) =>
    lab.keywords.some((word) => q.includes(word.toLowerCase())),
  );
}
function labCard(x) {
  return `<a class="lab-row" href="#/workbench/${x.id}"><span class="lab-thumb">${labFigure(x)}</span><span class="row-text"><small>${esc(x.source)}　/　${esc(x.kind)}</small><strong>${esc(x.title)}</strong><span>${esc(x.question)}</span></span><span class="row-link">打开实验</span></a>`;
}
export { esc, icon, read, write, notify, labs, findMatches, labCard };
