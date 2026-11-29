import { resources } from "../resources.js";
import { esc } from "../common.js";
import { getLocal, saveLocal } from "./state.js";
const book = resources.find((r) => r.id === "cs3-course");
const sorting = "cs3-sorting";

export function library(root, id) {
  const current = resources.find((r) => r.id === id),
    chapter = id === sorting;
  if (!current && !chapter) {
    root.innerHTML = `<p>没有这条馆藏。<a href="#/library/cs3-course">返回 CS3</a></p>`;
    return;
  }
  const course = id === book.id,
    merge = current?.experiment === "merge" && !course;
  const companion = current?.experiment === "join";
  const original = chapter ? "Sorting" : current.originalTitle;
  const name = chapter ? "排序" : current.title;
  const nodes = [
    ["cs3-course", "CS3 数据结构与算法", 0],
    [sorting, "第 8 章　排序", 1],
    ["merge-concepts", "8.9　归并概念", 2],
    ["merge-implementation", "8.10　归并实现", 2],
    ["outer-join", "SQLite · 左连接", 0],
    ["sqljs-api", "SQL.js · 查询入口", 0],
  ];
  const href = (k) => "#/library/" + k;
  const toc = nodes
    .map(
      ([k, t, level], index) =>
        `${index === 4 ? "<h3>关联资料</h3>" : ""}<a href="${href(k)}" data-depth="${level}" ${id === k ? 'aria-current="page"' : ""}>${t}</a>`,
    )
    .join("");
  const title = course ? "数据结构与算法" : name;
  const body = course
    ? `<p class="book-intro">从课程的第八章开始。<br>先看两段记录怎样合并，<br>再追踪它们写回数组的位置。</p><a class="chapter-entry" href="${href(sorting)}"><em>08</em><span><small>本次选读</small><strong>排序</strong></span><b>进入章节</b></a>`
    : chapter
      ? `<p>本章选读两节归并排序。</p><div class="chapter-list">${nodes
          .slice(2, 4)
          .map(
            ([k, t], i) =>
              `<a href="${href(k)}"><em>${i ? "8.10" : "8.9"}</em><span>${t.split("　")[1]}</span><small>${i ? "辅助数组" : "拆分与合并"}</small></a>`,
          )
          .join("")}</div>`
      : `${id === "merge-concepts" ? `<figure class="leaf-figure"><figcaption>两段有序记录 · 平台示意</figcaption><div class="blocks"><span>1<sub>A</sub>　2<sub>B</sub></span><span>1<sub>C</sub>　2<sub>D</sub></span></div><div class="diagram-rule">同键先取左段</div><div class="blocks output"><span>1<sub>A</sub>　1<sub>C</sub>　2<sub>B</sub>　2<sub>D</sub></span></div></figure>` : id === "merge-implementation" ? `<figure class="leaf-figure"><figcaption>写回路径 · 平台示意</figcaption><div class="path-line"><b>A</b><span>复制有序子段</span><b>temp</b></div><div class="path-line"><b>temp</b><span>比较段首，逐个写回</span><b>A</b></div></figure>` : id === "outer-join" ? `<figure class="leaf-figure"><figcaption>左表未配对的行 · 样本示意</figcaption><div class="path-line"><b>何晴</b><span>没有对应成绩</span><b>NULL</b></div></figure>` : `<figure class="leaf-figure"><figcaption>返回结构 · 接口导读</figcaption><code>db.exec(sql)</code><p>columns 保存列名。<br>values 保存结果行。</p></figure>`}
 <h2>阅读导引</h2>${current.paragraphs.map((t) => `<p>${esc(t)}</p>`).join("")}
 <a class="primary" href="#/lab/${merge ? "merge?values=1,2,1,2&" : "join?"}from=${encodeURIComponent(id)}">${merge ? (id === "merge-concepts" ? "用图中样本验证" : "用归并样本验证") : "用 SQL.js 验证"}</a>`;
  root.innerHTML = `<div class="library"><aside class="stacks"><p class="stacks-title">知识馆</p><div class="shelflabel">馆藏目录</div><nav aria-label="知识馆目录">${toc}</nav></aside><article class="leaf">
 <nav class="crumb" aria-label="阅读位置">${companion ? "关联资料" : `<a href="${href(book.id)}">CS3</a>${chapter || merge ? ` / <a href="${href(sorting)}">第 8 章</a>` : ""}${merge ? " / " + (id === "merge-concepts" ? "8.9" : "8.10") : ""}`}</nav><details class="mobile-toc"><summary>切换课程与章节</summary><nav>${toc}</nav></details>
 <span class="leaf-kind">${course ? "课程" : chapter ? "章节" : esc(current.kind)}　/　${esc(current?.source || "OpenDSA")}</span><h1 class="book-title">${esc(title)}</h1><p class="original" lang="en">${esc(original)}</p>${body}
 <details class="source"><summary>原始资料与版本</summary><p>${esc(current?.author || book.author)}　·　${esc(current?.version || book.version)}</p><p>${esc(current?.license || book.license)}　·　平台导读</p><a href="${esc(chapter ? book.url : current.url)}" target="_blank" rel="noopener">${chapter ? "查看原课程目录" : "查阅原文"}</a>　<a href="${esc((current || book).sourceUrl)}" target="_blank" rel="noopener">来源版本</a></details>
 <div class="book-tools"><button id="bookmark"></button><details><summary>我的笔记</summary><label>本机草稿<textarea id="reading-note" maxlength="2000"></textarea></label></details></div></article></div>`;
  saveLocal("last-read", id);
  const bm = root.querySelector("#bookmark"),
    note = root.querySelector("#reading-note");
  function mark() {
    const on = getLocal("saved:" + id, false);
    bm.textContent = on ? "已收藏" : "收藏本页";
    bm.setAttribute("aria-pressed", String(on));
  }
  bm.onclick = () => {
    saveLocal("saved:" + id, !getLocal("saved:" + id, false));
    mark();
  };
  mark();
  note.value = getLocal("note:" + id, "");
  note.oninput = () => saveLocal("note:" + id, note.value);
}
