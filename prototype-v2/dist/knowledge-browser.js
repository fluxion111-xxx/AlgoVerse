import { subjects, courses, routes } from "./knowledge-index.js";
import { esc } from "./common.js";
import { resources } from "./resources.js";

// View selection only. Resource content, notes and experiment runs belong to their existing owners.
const view = { mode: "shelf", subject: "", course: "", chapter: "", point: "", route: "" };
const names = { shelf: "资源书架", index: "学科与课程", routes: "学习路线" };
const option = (id, title, selected) =>
  `<option value="${esc(id)}" ${id === selected ? "selected" : ""}>${esc(title)}</option>`;
const source = (url, label) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
function actions(item) {
  const links = [source(item.url, "打开原文")];
  if (item.localId) links.unshift(`<a href="#/read/${encodeURIComponent(item.localId)}">站内阅读</a>`);
  if (item.labId) links.push(`<a href="#/workbench/${encodeURIComponent(item.labId)}">进入实验</a>`);
  return links.join("");
}
function relatedReading(point) {
  const entries = (point.relatedIds || []).map(id => resources.find(r => r.id === id)).filter(Boolean);
  if (!entries.length) return "";
  return `<aside class="index-related"><span>关联选读</span>${entries.map(r =>
    `<a href="#/read/${encodeURIComponent(r.id)}">${esc(r.source)} · ${esc(r.title)}</a>`
  ).join("")}</aside>`;
}
function locate(courseId, chapterId, pointId) {
  const course = courses.find(c => c.id === courseId);
  const chapter = course?.chapters.find(c => c.id === chapterId);
  return { course, chapter, point: chapter?.points.find(p => p.id === pointId) };
}
function openLocation(course, chapter, point) {
  Object.assign(view, {
    mode: "index", subject: course.subjects.includes(view.subject) ? view.subject : course.subjects[0],
    course: course.id, chapter: chapter?.id || "", point: point?.id || "",
  });
}
export function readerContext(resourceId) {
  for (const course of courses) {
    if (course.localId === resourceId) return {course};
    for (const chapter of course.chapters) {
      const point = chapter.points.find(p => p.localId === resourceId || p.relatedIds?.includes(resourceId));
      if (point) return {course, chapter, point, supplementary: point.localId !== resourceId};
    }
  }
}
export function contextLink(resourceId) {
  const hit = readerContext(resourceId);
  if (!hit) return "";
  const labels = [subjects.find(s => s.id === hit.course.subjects[0])?.title,
    hit.course.title, hit.chapter?.title, hit.point?.title].filter(Boolean);
  return `<p class="reading-context">${hit.supplementary ? "关联课程 · " : ""}<a href="#/knowledge" data-read-context="${esc(resourceId)}">${labels.map(esc).join(" › ")}</a></p>`;
}
export function setReaderContext(resourceId) {
  const hit = readerContext(resourceId);
  if (hit) openLocation(hit.course, hit.chapter, hit.point);
}
function courseIndex() {
  const matches = courses.filter(c => !view.subject || c.subjects.includes(view.subject));
  const course = matches.find(c => c.id === view.course) || matches[0];
  if (course) view.course = course.id;
  const chapter = course?.chapters.find(c => c.id === view.chapter) || course?.chapters[0];
  if (chapter) view.chapter = chapter.id;
  const selectors = `<div class="index-selectors">
    <label>学科<select data-select="subject">${option("", "全部学科", view.subject)}${subjects.map(s => option(s.id, s.title, view.subject)).join("")}</select></label>
    <label>课程与资料<select data-select="course">${matches.map(c => option(c.id, c.title, course?.id)).join("")}</select></label></div>`;
  if (!course) return selectors + "<p>该学科尚待编目。</p>";
  return selectors + `<header class="course-heading"><div><small>${esc(course.source)} · ${course.localId ? "站内选读" : "原站索引"}</small>
    <h2>${esc(course.title)}</h2><p lang="en">${esc(course.originalTitle || "")}</p></div>
    <div class="index-links">${actions(course)}</div></header>
    <div class="chapter-browser"><div class="chapter-selector"><label>章节<select data-select="chapter">${course.chapters.map(c => option(c.id, c.title, chapter?.id)).join("")}</select></label>
    ${chapter ? source(chapter.url, "查看原章") : ""}</div>
    <section class="point-list" aria-label="章节知识点">${chapter?.points.map(point =>
      `<div class="knowledge-point" ${point.id === view.point ? 'data-picked="true"' : ""}><div><strong>${esc(point.title)}</strong>
      <small lang="en">${esc(point.originalTitle || "")}</small></div><div class="index-links">${actions(point)}</div>${relatedReading(point)}</div>`
    ).join("") || "<p>此章可在原站阅读。</p>"}</section></div>`;
}
function learningRoutes() {
  const route = routes.find(r => r.id === view.route) || routes[0];
  if (!route) return "<p>尚无选读路线。</p>";
  view.route = route.id;
  return `<div class="index-selectors"><label>选读路线<select data-select="route">${routes.map(r => option(r.id, r.title, route.id)).join("")}</select></label></div>
    <p class="route-note">从任一知识点开始。</p><ol class="reading-trail">${route.steps.map((step, i) => {
      const {course, chapter, point} = locate(step.courseId, step.chapterId, step.pointId);
      if (!point) return "";
      return `<li><div><small>${esc(course.title)} › ${esc(chapter.title)}</small>
        <button type="button" data-step-index="${i}">${esc(point.title)}</button></div>
        <div class="index-links">${actions(point)}</div></li>`;
    }).join("")}</ol>`;
}
export function mountKnowledgeBrowser(root) {
  const shelf = root.querySelector("#local-shelf");
  const panel = root.querySelector("#curriculum");
  const modes = root.querySelector("#knowledge-modes");
  const caption = root.querySelector(".library-title .kicker");
  modes.innerHTML = Object.entries(names).map(([id, label]) =>
    `<button type="button" data-mode="${id}" aria-controls="${id === "shelf" ? "local-shelf" : "curriculum"}">${label}</button>`
  ).join("");
  function render() {
    for (const button of modes.children) button.setAttribute("aria-pressed", String(view.mode === button.dataset.mode));
    if (view.mode === "shelf") caption.textContent = [...new Set(resources.map(r => r.source))].join(" / ");
    else if (view.mode === "index") caption.textContent = `${subjects.length} 个学科 · ${courses.length} 门课程与教材`;
    else caption.textContent = "选读路线 · 平台整理";
    shelf.hidden = view.mode !== "shelf";
    panel.hidden = !shelf.hidden;
    if (!panel.hidden) panel.innerHTML = view.mode === "index" ? courseIndex() : learningRoutes();
  }
  modes.onclick = event => {
    const button = event.target.closest("[data-mode]");
    if (button) {view.mode = button.dataset.mode; render();}
  };
  panel.onchange = event => {
    const key = event.target.dataset.select;
    if (!key) return;
    view[key] = event.target.value;
    if (key === "subject") view.course = "";
    if (key === "subject" || key === "course") view.chapter = "";
    view.point = "";
    render();
    panel.querySelector(`[data-select="${key}"]`)?.focus({preventScroll:true});
  };
  panel.onclick = event => {
    const stepButton = event.target.closest("[data-step-index]");
    if (!stepButton) return;
    const step = routes.find(r => r.id === view.route).steps[Number(stepButton.dataset.stepIndex)];
    const hit = locate(step.courseId, step.chapterId, step.pointId);
    openLocation(hit.course, hit.chapter, hit.point);
    render();
    panel.querySelector('[data-picked] a')?.focus();
  };
  render();
}
