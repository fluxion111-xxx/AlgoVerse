import { labs, read, esc } from "./common.js";
import { runExperiment } from "./engine.js";
import { beginSilk } from "./silk.js";
const plates = [
  {
    image: "observatory",
    credit: "braincontour",
    location: "美国 · 新墨西哥州",
    source: "https://www.pexels.com/photo/5032708/",
    name: "射电观测",
    en: "Observatory",
    note: "射电望远镜阵列",
    alt: "蓝天下成排的银白色射电望远镜",
    position: "45% 51%",
  },
  {
    image: "cover",
    credit: "SpaceX",
    location: "航天飞行控制",
    source: "https://www.pexels.com/photo/586104/",
    name: "控制大厅",
    en: "Infrastructure",
    note: "控制大厅里的数据屏",
    alt: "控制大厅的研究人员面对巨幅地图与数据投影",
    position: "54% 50%",
  },
  {
    image: "human",
    credit: "ThisIsEngineering",
    location: "飞行模拟实验",
    source: "https://www.pexels.com/photo/3862150/",
    name: "人与计算",
    en: "People",
    note: "走进飞行模拟舱",
    alt: "两名操作员在飞行模拟器里工作",
    position: "54% 46%",
  },
  {
    image: "archive",
    credit: "Muhammad Azmir",
    location: "复古计算设备",
    source: "https://www.pexels.com/photo/35253092/",
    name: "计算档案",
    en: "Archive",
    note: "计算机的早期控制台",
    alt: "老式计算机的实体控制台",
    position: "50% 45%",
  },
];

function photo(key, alt, extra = "") {
  return `<img src="./assets/${key}.webp" alt="${esc(alt)}" ${extra}>`;
}
function badge(english, chinese) {
  return `<div class="folio-label"><span lang="en">${english}</span><i></i><span>${chinese}</span></div>`;
}
function jump(href, label, solid = false) {
  return `<a class="field-action${solid ? " solid" : ""}" href="${href}"><span>${label}</span></a>`;
}
function bookFeature(id, kicker, title, summary, file, alt) {
  return `<a class="book-feature" data-gallery-motion data-gallery-link href="#/read/${id}"><figure>${photo(file, alt, 'data-gallery-image loading="lazy"')}</figure><div><small lang="en">${kicker}</small><h3 data-gallery-caption>${title}</h3><p>${summary}</p><span>打开阅读</span></div></a>`;
}
export function catalogueIntro() {
  return `<header class="shelf-head"><div>${badge("OPEN LIBRARY", "开放书目")}<h1>知识中心<span lang="en">Library</span></h1><p>读原始教材，查实现细节。</p></div><a data-gallery-link data-gallery-motion href="#/read/cs3-course" class="shelf-lead"><figure>${photo("observatory", plates[0].alt, "data-gallery-image")}</figure><div><small>OpenDSA　/　CS3</small><strong data-gallery-caption>打开算法原课</strong></div></a></header>`;
}
export function labIntro() {
  return `<header class="lab-lead"><div>${badge("EXPERIMENT STUDIO", "实验中心")}<h1>想验证什么？</h1><p>写个想法，或直接运行一组对照。</p><button class="lab-shortcut" data-scroll-to="runnable">浏览可运行实验</button></div><figure>${photo("human", plates[2].alt)}<figcaption>人与计算　/　摄影手记</figcaption></figure></header>`;
}
export function readerImage(r) {
  const images = {
    archive: "早期计算机的控制台",
    scope: "实验桌上的示波器",
    optics: "显微镜下的元件检查",
    programming: "两人在电脑前核对代码",
    observatory: "新墨西哥州的射电望远镜",
  };
  return `<figure class="reader-plate">${photo(r.image, images[r.image] || "计算机科学主题摄影", "data-gallery-detail-image")}<figcaption>主题摄影　/　${esc(images[r.image] || r.source)}</figcaption></figure>`;
}
export function renderHome(root) {
  const last = labs.find((x) => x.id === read("last-lab", ""));
  const deck = plates
    .map(
      (p, i) =>
        `<button data-photo="${i}" aria-label="查看${p.name}" aria-pressed="${i === 0}">${photo(p.image, "", 'loading="lazy"')}<span>${p.name}</span></button>`,
    )
    .join("");
  root.innerHTML = `<section class="field-cover" aria-label="计算现场">
    <div class="cover-stage">
      <div class="field-plate" id="field-photo"></div>
      <div class="field-veil"></div>
      <canvas class="field-silk" aria-hidden="true"></canvas>
      <div class="field-copy">
        ${badge("ALGOVERSE JOURNAL", "计算机科学开放实验室")}
        <h1><span><em>走进</em></span><span><em>计算现场<span class="title-dot">.</span></em></span></h1>
        <p>翻开真实教材。<br>把自己的猜想跑一遍。</p>
        <div class="field-actions">${jump("#/experiments", "进入实验中心", true)}${jump("#/knowledge", "翻阅知识库")}</div>
      </div>
      <div class="plate-legend" aria-live="polite"></div>
    </div>
    <div class="contact-bar">
      <button class="chapter-down" data-scroll-to="spotlight"><i aria-hidden="true"></i><span>浏览本期选读</span></button>
      <div class="field-credit"></div>
      <div class="plate-counter"><b>01</b><span> / ${String(plates.length).padStart(2, "0")}</span></div>
      <div class="contact-frames" aria-label="切换摄影">${deck}</div>
    </div>
  </section>
  <section id="spotlight" class="spotlight">
    <div class="spot-intro"><div class="reading-pin">${badge("READING ROOM", "本期选读")}<h2>从一处细节<span>读懂算法。</span></h2>
      <p>两条记录，键值相同。<br>排完序，谁在前面？</p>
      ${jump("#/read/merge-concepts", "翻开归并排序")}
      <div class="spot-meta"><b>OpenDSA</b><span>CS3　／　Sorting</span></div></div>
    </div>
    <div class="spot-material"><a class="archive-print" href="#/read/merge-concepts" data-gallery-motion data-gallery-link>
      ${photo("archive", plates[3].alt, 'loading="lazy" data-gallery-image')}<span class="print-corner">阅读</span></a>
      <div class="photo-note"><strong>计算档案</strong><span>主题摄影　/　历史现场</span></div>
      <div class="excerpt"><small>OpenDSA　／　归并排序</small><h3>键值相同，也能分先后。</h3><p>给两条记录各贴一个编号。<br>比较键值，再检查编号顺序。</p></div><div class="shelf-pair"><a href="#/read/merge-implementation"><small>教材　/　OpenDSA</small><b>看记录怎样移动</b></a><a href="#/knowledge"><small>课程、源码与规范</small><b>翻阅资源目录</b></a></div>
    </div>
  </section>
  <section class="bench-sample" aria-labelledby="mini-title">
    <div class="mini-heading">${badge("LIVE EXPERIMENT", "桌面实验")}<h2 id="mini-title">相等时，<br><em>先取哪边？</em></h2><p>输入是两段有序记录。<br>字母标出原来的位置。</p>${jump("#/workbench/merge", "进入完整工作台")}</div>
    <div class="merge-sheet"><div class="merge-top"><strong>归并观测台</strong><small>STABLE MERGE</small></div><div class="merge-toggle" aria-label="选择同键规则"><button data-tie="left" aria-pressed="true">同键取左</button><button data-tie="right" aria-pressed="false">同键取右</button></div>
    <div class="flow-plot" aria-live="polite"></div><div class="merge-foot"><span>同键逆序</span><b id="mini-result"></b></div></div>
  </section>
  <section class="field-gallery"><header>${badge("SOURCE FILES", "源码与文档")}<h2>查询的两面<span>.</span></h2><p>从 SQL 的执行入口，<br>追到消失的那一行。</p></header>
    <div class="book-pair">${bookFeature("outer-join", "SQLite　/　SELECT", "左连接的空行", "挪动条件，观察空值。", "scope", "实验台上的示波器")}${bookFeature("sqljs-api", "SQL.js　/　WebAssembly", "浏览器怎样运行查询", "对照源码和执行结果。", "programming", "两人在笔记本电脑上查看代码")}</div>
    <div class="field-outro">${jump("#/workbench/join", "运行左连接实验", true)}${last ? jump("#/workbench/" + last.id, "继续上次实验") : ""}</div>
  </section>`;
  let current = -1;
  const plateRoot = root.querySelector("#field-photo");
  const stage = root.querySelector(".cover-stage");
  const applyPlate = (i) => {
    if (current === i) return;
    current = i;
    const p = plates[i];
    stage.dataset.plate = p.image;
    const old = plateRoot.lastElementChild;
    const frame = document.createElement("div");
    frame.className = "photograph";
    frame.innerHTML = photo(
      p.image,
      p.alt,
      `class="hero-photo" fetchpriority="high" style="object-position:${p.position}"`,
    );
    plateRoot.append(frame);
    if (old) {
      old.classList.add("outgoing");
      old.querySelector("img")?.classList.remove("hero-photo");
      frame.classList.add("incoming");
      old.addEventListener("animationend", () => old.remove(), { once: true });
      setTimeout(() => old.remove(), 900);
    }
    root.querySelector(".plate-legend").innerHTML =
      `<small>${p.en.toUpperCase()}　/　${String(i + 1).padStart(2, "0")}</small><strong>${p.note}</strong><a class="mobile-credit" href="${p.source}" rel="noopener" target="_blank">${p.credit}</a>`;
    if (old && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      root.querySelector(".plate-legend").animate(
        [
          { opacity: 0.2, translate: "0 8px" },
          { opacity: 1, translate: "0" },
        ],
        { duration: 400, easing: "ease-out" },
      );
    }
    root.querySelector(".field-credit").innerHTML =
      `<span>${p.location}</span><a href="${p.source}" target="_blank" rel="noopener">摄影　${p.credit}</a>`;
    root.querySelector(".plate-counter b").textContent = String(i + 1).padStart(
      2,
      "0",
    );
    root
      .querySelectorAll("[data-photo]")
      .forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
  };
  applyPlate(0);
  const switches = [...root.querySelectorAll("[data-photo]")];
  switches.forEach((button, i) => {
    button.onclick = () => applyPlate(i);
    button.onkeydown = (event) => {
      const offset = {
        ArrowUp: -1,
        ArrowLeft: -1,
        ArrowDown: 1,
        ArrowRight: 1,
      }[event.key];
      if (!offset) return;
      event.preventDefault();
      const next = (i + offset + switches.length) % switches.length;
      switches[next].focus({ preventScroll: true });
      applyPlate(next);
    };
  });
  const plot = root.querySelector(".flow-plot");
  async function plotMerge(tie) {
    const { rows, metrics } = await runExperiment("stable-merge", {
      tie,
      values: [1, 2, 1, 2],
    });
    if (!plot.isConnected) return;
    const ids = rows.map(([id]) => id);
    const x = (i) => 42 + i * 94;
    const letter = (id) => String.fromCharCode(64 + id);
    const node = (id, i, y) =>
      `<g><rect x="${x(i) - 25}" y="${y - 16}" width="50" height="32" rx="2"/><text x="${x(i)}" y="${y + 5}">${[1, 2, 1, 2][id - 1]} · ${letter(id)}</text></g>`;
    plot.innerHTML = `<div class="plot-label"><span>输入 · 左半段</span><span>右半段</span></div><svg viewBox="0 0 366 144" role="img" aria-label="输出顺序 ${ids.map(letter).join("、")}">${ids.map((id, i) => `<path class="flow-${id}" d="M ${x(id - 1)} 34 C ${x(id - 1)} 74, ${x(i)} 74, ${x(i)} 111"/>`).join("")}${[1, 2, 3, 4].map((id, i) => node(id, i, 19)).join("")}${ids.map((id, i) => node(id, i, 125)).join("")}</svg><div class="plot-label"><span>合并后</span></div>`;
    root.querySelector("#mini-result").textContent = metrics.inversions + " 对";
    root
      .querySelectorAll("[data-tie]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.tie === tie)),
      );
  }
  root
    .querySelectorAll("[data-tie]")
    .forEach((b) => (b.onclick = () => plotMerge(b.dataset.tie)));
  plotMerge("left");
  return beginSilk(root);
}
