import { esc } from "../common.js";

// Replay archived engine output only. The workbench owns all new runs and history.
let archive;
function readArchive() {
  archive ??= fetch(new URL("./provenance.json", import.meta.url))
    .then(response => {
      if (!response.ok) throw Error("Sample archive unavailable");
      return response.json();
    })
    .catch(error => {
      archive = undefined;
      throw error;
    });
  return archive;
}

function sampleHeader(lab) {
  return `<header><small>${esc(lab.kind)} · 样本回放</small><h3>${esc(lab.title)}</h3></header>`;
}
function workbenchLink(lab) {
  return `<a class="sample-run" href="#/workbench/${encodeURIComponent(lab.id)}">进入工作台实跑</a>`;
}
function press(buttons, value, key) {
  buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset[key] === value)));
}

function mountJoin(section, replay) {
  const stage = section.querySelector(".sample-media");
  const threshold = replay.on.config.threshold;
  stage.innerHTML = `<div class="join-switch" role="group" aria-label="样本筛选条件的位置">
      <span>条件位置</span><button type="button" data-placement="on">ON</button><button type="button" data-placement="where">WHERE</button></div>
    <p class="join-clause"><code></code></p>
    <div class="sample-relation"><table><caption>样本输出</caption><thead><tr>${replay.on.columns.map(col => `<th scope="col">${esc(col)}</th>`).join("")}</tr></thead><tbody></tbody></table></div>
    <p class="join-tally" aria-live="polite"></p>`;
  const group = stage.querySelectorAll("[data-placement]");
  function update(key) {
    const sample = replay[key];
    press(group, key, "placement");
    stage.querySelector("code").textContent = sample.sql.split("\n").find(line => line.includes(":minScore")).trim().replace(":minScore", String(threshold));
    stage.querySelector("tbody").innerHTML = sample.rows.map(row =>
      `<tr>${row.map(value => `<td>${value === null ? "<i>NULL</i>" : esc(value)}</td>`).join("")}</tr>`
    ).join("");
    stage.querySelector(".join-tally").textContent = `${sample.metrics.rowCount} 行 · ${sample.metrics.unmatchedCount} 个空值`;
  }
  group.forEach(button => button.onclick = () => update(button.dataset.placement));
  update("on");
}

// Every engine trace gives a half-open range and the record IDs after that merge.
// Apply those stored slices to the previous frame, without sorting a second time.
function traceFrames(sample) {
  const frames = [sample.config.values.map((_, i) => i + 1)];
  for (const step of sample.steps) {
    const match = /区间 \[(\d+), (\d+)\) · 编号 ([\d、]+)$/u.exec(step);
    if (!match) throw Error("Unknown merge trace format");
    const start = Number(match[1]);
    const end = Number(match[2]);
    const ids = match[3].split("、").map(Number);
    if (ids.length !== end - start) throw Error("Incomplete merge trace");
    const next = frames.at(-1).slice();
    next.splice(start, ids.length, ...ids);
    frames.push(next);
  }
  return frames;
}

function mountMerge(section, replay) {
  const stage = section.querySelector(".sample-media");
  const values = replay.left.config.values;
  const frames = { left: traceFrames(replay.left), right: traceFrames(replay.right) };
  const maxStep = frames.left.length - 1;
  const x = i => 55 + 350 * i / Math.max(values.length - 1, 1);
  stage.innerHTML = `<div class="merge-rules" role="group" aria-label="样本同键规则"><span>同键先取</span>
      <button type="button" data-rule="left">左侧</button><button type="button" data-rule="right">右侧</button></div>
    <svg class="merge-lanes" viewBox="0 0 460 154" aria-hidden="true" focusable="false">
      ${values.map((key,i) => `<text x="${x(i)}" y="20">#${i+1} · ${esc(key)}</text><circle cx="${x(i)}" cy="31" r="3"/><path class="thread thread-${key}" data-thread="${i+1}"/>`).join("")}
      ${values.map((key,i) => `<g class="moving-record" data-record="${i+1}"><circle r="18"/><text y="6">${esc(key)}</text><text class="token-id" y="39">#${i+1}</text></g>`).join("")}
    </svg>
    <div class="merge-scrub"><label>归并步骤<input data-step type="range" min="0" max="${maxStep}" step="1" value="${maxStep}"></label>
      <output aria-live="polite"></output></div>`;
  let rule = "left";
  const rules = stage.querySelectorAll("[data-rule]");
  const slider = stage.querySelector("[data-step]");
  const output = stage.querySelector("output");
  function draw() {
    const frame = Number(slider.value);
    const order = frames[rule][frame];
    for (const [slot, id] of order.entries()) {
      const startX = x(id - 1);
      const endX = x(slot);
      const line = stage.querySelector(`[data-thread="${id}"]`);
      line.setAttribute("d", `M${startX} 31 C${startX} 68,${endX} 62,${endX} 99`);
      stage.querySelector(`[data-record="${id}"]`).style.transform = `translate(${endX}px,109px)`;
    }
    const phase = frame === 0 ? "输入顺序" : frame === maxStep ? "归并完成" : `合并第 ${frame} 段`;
    const progress = frame === maxStep ? ` · 同键逆序 ${replay[rule].metrics.inversions} 对` : "";
    output.textContent = `${frame}/${maxStep} · ${phase}${progress}`;
    slider.setAttribute("aria-valuetext", `${phase}，记录顺序 ${order.join("、")}`);
    // Expose the same record order to readers who do not use the range control.
    output.setAttribute("aria-label", `${output.textContent}，记录顺序 ${order.join("、")}`);
  }
  rules.forEach(button => {
    button.onclick = () => {
      rule = button.dataset.rule;
      press(rules, rule, "rule");
      draw();
    };
  });
  slider.oninput = draw;
  press(rules, rule, "rule");
  draw();
}

const previews = new Map([["sql-join", mountJoin], ["stable-merge", mountMerge]]);

export function mountSamples(host, filteredLabs) {
  host.replaceChildren();
  if (!filteredLabs.length) {
    host.innerHTML = '<p class="empty">没有匹配的实验。</p>';
    return;
  }
  for (const lab of filteredLabs) {
    const section = document.createElement("article");
    section.className = "sample-station";
    section.dataset.sample = lab.id;
    const render = previews.get(lab.engineId);
    section.innerHTML = sampleHeader(lab) + '<div class="sample-media"></div>' + workbenchLink(lab);
    host.append(section);
    if (!render) {
      section.querySelector("small").textContent = lab.kind;
      continue;
    }
    const slot = section.querySelector(".sample-media");
    slot.textContent = "载入样本…";
    readArchive().then(data => {
      if (section.parentElement !== host) return;
      render(section, data.assets.find(item => item.engine === lab.engineId).replay);
    }).catch(() => {
      slot.textContent = "样本暂未载入。";
    });
  }
}
