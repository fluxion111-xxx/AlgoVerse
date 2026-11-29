import { silverSurface } from "./silver-surface.js";
import { mountLiquid } from "./liquid.js";
import { resources } from "../resources.js";
import { esc, read, write, labs } from "../common.js";
import { runExperiment } from "../engine.js";
import { mountScrollMotion } from "./scroll-motion.js";

const $ = (s) => document.querySelector(s),
  reduced = matchMedia("(prefers-reduced-motion: reduce)");
const scenes = [
  { url: "media/frontier.webp", name: "高性能计算", alt: "Frontier 超算的机柜与冷却管线", focalY: 0.53 },
  { url: "media/developer.webp", name: "软件开发", alt: "开发者在多屏工作站查看代码", focalY: 0.43 },
  { url: "media/processor.webp", name: "芯片与电路", alt: "计算机主板上的芯片和电路", focalY: 0.57 },
  { url: "../visual-assets/robotics.webp", name: "机器人控制", alt: "工业设备上的白色机械臂", focalY: 0.47 },
];
const media = $("#hero-media");
const liquid = mountLiquid(media, scenes.map(scene => scene.url), scenes.map(scene => scene.focalY));
const dock = $(".scene-dock");
const progress = $("#scene-progress");
const interval = 5600;
let current = 0;
let elapsed = 0;
let previousTime = null;
let frame = 0;
let visible = true;
let ready = false;
dock.innerHTML = scenes.map((s, i) =>
  `<button data-scene="${i}" aria-label="查看${s.name}" aria-pressed="false"><img src="${s.url}" alt=""></button>`
).join("");
function drawProgress() {
  progress.value = elapsed / interval;
}
function selectScene(index) {
  current = index;
  elapsed = 0;
  previousTime = null;
  drawProgress();
  liquid.go(index);
  media.setAttribute("aria-label", scenes[index].alt);
  $("#scene-counter").textContent = String(index + 1).padStart(2, "0") + " / 04";
  [...dock.children].forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
}
function tick(now) {
  if (previousTime !== null) elapsed += now - previousTime;
  previousTime = now;
  if (elapsed >= interval) selectScene((current + 1) % scenes.length);
  else drawProgress();
  frame = requestAnimationFrame(tick);
}
function syncClock() {
  cancelAnimationFrame(frame);
  previousTime = null;
  if (ready && visible && !reduced.matches && !document.hidden && !document.querySelector("dialog[open]"))
    frame = requestAnimationFrame(tick);
}
[...dock.children].forEach((button, i) => {
  button.onclick = () => selectScene(i);
  button.onkeydown = e => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (i + step + scenes.length) % scenes.length;
    dock.children[next].focus({preventScroll: true});
    selectScene(next);
  };
});
const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncClock(); });
visibility.observe(media);
document.addEventListener("visibilitychange", syncClock);
window.addEventListener("pageshow", syncClock);
reduced.addEventListener("change", syncClock);
const modalObserver = new MutationObserver(syncClock);
document.querySelectorAll("dialog").forEach(dialog => modalObserver.observe(dialog, {attributes: true, attributeFilter: ["open"]}));
media.setAttribute("role", "img");
selectScene(0);
syncClock();
liquid.ready.then(() => {ready = true; syncClock();});
const search = $("#search-dialog"),
  query = $("#query");
function searchResults() {
  const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const entries = [
    ...resources.map((r) => ({
      type: r.kind,
      title: r.title,
      text: [r.source, r.originalTitle, ...r.tags].join(" "),
      url: "../index.html#/read/" + r.id,
    })),
    ...labs.map((l) => ({
      type: "实验",
      title: l.title,
      text: [l.source, l.question, ...l.keywords].join(" "),
      url: "../index.html#/workbench/" + l.id,
    })),
  ];
  const items = entries.filter((x) =>
    words.every((w) => (x.title + " " + x.text).toLowerCase().includes(w)),
  );
  $("#search-results").innerHTML =
    items
      .map(
        (x) =>
          `<a href="${x.url}"><small>${esc(x.type)}</small><span>${esc(x.title)}</span></a>`,
      )
      .join("") || "<p>没有匹配结果。换个词再试试。</p>";
}
function openSearch() {
  query.value = "";
  searchResults();
  search.showModal();
  query.focus();
}
$("#open-search").onclick = $("#search-invite").onclick = openSearch;
query.oninput = searchResults;
$("#open-menu").onclick = () => $("#menu-dialog").showModal();
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("#explore-down").onclick = () =>
  $("#knowledge").scrollIntoView({
    behavior: reduced.matches ? "instant" : "smooth",
  });
$(".skip").onclick = (e) => {
  e.preventDefault();
  $("#content").focus();
};
const last = labs.find((l) => l.id === read("last-lab", ""));
$(".resume").innerHTML = last
  ? `<div><small>继续探究</small><a href="../index.html#/workbench/${last.id}">${esc(last.title)}</a></div>`
  : `<div><small>从哪儿开始？</small><a href="../index.html#/experiments">找一个想验证的问题</a></div>`;
const idea = $("#idea");
idea.value = read("idea", "");
idea.oninput = () => write("idea", idea.value);
let inspirationIndex = 0;
$("#inspiration").onclick = () => {
  idea.value = labs[inspirationIndex++ % labs.length].prompt;
  idea.dispatchEvent(new Event("input"));
  idea.focus();
};
$("#idea-form").onsubmit = (e) => {
  e.preventDefault();
  if (!idea.value.trim()) {
    idea.focus();
    return;
  }
  if (write("idea", idea.value.trim()))
    location.href = "../index.html#/experiments";
};
let tie = "left",
  version = 0;
async function merge(t) {
  tie = t;
  const epoch = ++version;
  const r = await runExperiment("stable-merge", {
    values: [2, 1, 2, 1],
    tie: t,
  });
  if (epoch !== version) return;
  const labels = ["A", "B", "C", "D"],
    x = (i) => 175 + i * 190;
  const node = (id, i, y) =>
    `<g><rect x="${x(i) - 39}" y="${y - 24}" width="78" height="48" rx="2"/><text x="${x(i)}" y="${y + 7}">${[2, 1, 2, 1][id - 1]}<tspan font-size="11" dy="7"> ${labels[id - 1]}</tspan></text></g>`;
  const output = r.rows.map(([id]) => id);
  $("#merge-viz").innerHTML =
    `<svg viewBox="0 0 940 250" role="img" aria-label="输入 2A、1B、2C、1D，输出 ${output.map((id) => [2, 1, 2, 1][id - 1] + labels[id - 1]).join("、")}"><text class="label" x="50" y="50">输入</text><text class="label" x="50" y="204">输出</text>${output.map((id, i) => `<path class="${id > 2 ? "accent-path" : ""}" d="M${x(id - 1)} 72 C${x(id - 1)} 141 ${x(i)} 121 ${x(i)} 174"/>`).join("")}${[1, 2, 3, 4].map((id, i) => node(id, i, 48)).join("")}${output.map((id, i) => node(id, i, 198)).join("")}</svg>`;
  $("#merge-metric").textContent = r.metrics.inversions + " 对";
  $(".observation").textContent =
    t === "left" ? "同键记录保留原有次序。" : "同键记录改变了原有次序。";
  document
    .querySelectorAll("[data-tie]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.tie === t)),
    );
  if (!reduced.matches)
    document.querySelectorAll("#merge-viz path").forEach((path) => {
      const len = path.getTotalLength();
      path.animate(
        [
          { strokeDasharray: len, strokeDashoffset: len },
          { strokeDasharray: len, strokeDashoffset: 0 },
        ],
        { duration: 600, easing: "ease-out" },
      );
    });
}
document
  .querySelectorAll("[data-tie]")
  .forEach((b) => (b.onclick = () => merge(b.dataset.tie)));
merge(tie);
$("#open-workbench").onclick = () => {
  if (write("config:merge", { values: [2, 1, 2, 1], tie }))
    location.href = "../index.html#/workbench/merge";
};
const stopScroll = await mountScrollMotion();
const stopSurface = silverSurface($("#silver-surface"));
window.addEventListener(
  "pagehide",
  (event) => {
    if(event.persisted)return;
    stopScroll();
    stopSurface();
    cancelAnimationFrame(frame);
    visibility.disconnect();
    modalObserver.disconnect();
    liquid.dispose();
  },
  { once: true },
);
window.cinemaReady = liquid.ready;

function updateNav(){document.querySelector(".masthead").classList.toggle("scrolled",scrollY>55);}
window.addEventListener("scroll",updateNav,{passive:true});updateNav();
