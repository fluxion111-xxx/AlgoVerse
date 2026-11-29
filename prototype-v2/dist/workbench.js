import { labFigure } from "./visuals.js";
import { presentations } from "./presentations.js";
import { engines, runExperiment } from "./engine.js";
import { esc, icon, read, write } from "./common.js";
export function workbench(main, lab, initial) {
  const ui = presentations[lab.engineId],
    engine = engines[lab.engineId];
  if (!ui || !engine) {
    main.innerHTML =
      '<section class="wrap missing"><h1>适配器尚未就绪</h1><a class="text-link" href="#/experiments">返回实验中心</a></section>';
    return () => {};
  }
  const [first, second] = ui.variants,
    optionKey = ui.variantKey,
    labels = ui.caption;
  const views = {
    design: "实验设计",
    history: "运行记录",
    compare: "对照诊断",
    notes: "想法与猜想",
  };
  const storageKey = "runs:" + lab.id;
  let runs = read(storageKey, []),
    cfg = read("config:" + lab.id, engine.defaultConfig),
    view = Object.hasOwn(views, initial) ? initial : "design",
    controller = null,
    disposed = false;
  let selected = runs[0]?.id,
    ids = [runs[1]?.id || "", runs[0]?.id || ""];
  let question = read("question:" + lab.id, lab.prompt),
    hypothesis = read("hypothesis:" + lab.id, ""),
    prediction = read("prediction:" + lab.id, "");
  let msg = "";
  write("last-lab", lab.id);
  function cfgName(c) {
    return labels[c[optionKey]] + " · " + ui.summary(c);
  }
  const metricLabel = ui.metricLabel;
  function metric(r) {
    return ui.metric(r);
  }
  function title(r) {
    return `${new Date(r.completedAt).toLocaleTimeString("zh-CN", { hour12: false })} · ${cfgName(r.config)}`;
  }
  function resultTable(r) {
    return `<div class="table-wrap"><table><thead><tr>${r.columns.map((x) => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${r.rows.map((row) => `<tr>${row.map((x) => `<td>${x === null ? "<em>NULL</em>" : esc(x)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${r.columns.length}">查询返回零行。</td></tr>`}</tbody></table></div>`;
  }
  function snapshot(r) {
    return `<div class="result-head"><small>${esc(r.version)}</small><strong>${esc(metric(r))}<span>${metricLabel}</span></strong></div>${resultTable(r)}<details class="steps"><summary>查看执行依据</summary><p>${esc(cfgName(r.config))}</p>${r.steps.map((x) => `<p>${esc(x)}</p>`).join("")}${r.hypothesis ? `<p>当时的猜想 · ${esc(r.hypothesis)}</p>` : ""}</details>`;
  }
  function noteForm() {
    return `<label class="field-label" for="research-q">我的问题</label><textarea id="research-q" maxlength="400">${esc(question)}</textarea><label class="field-label" for="hypothesis">我的猜想</label><textarea id="hypothesis" maxlength="600" placeholder="我猜……因为……">${esc(hypothesis)}</textarea><label class="field-label" for="prediction">预测可测结果</label><select id="prediction">${[
      ["", "暂不预测"],
      ["gt", ui.predictionSubject + "更多"],
      ["eq", "两组相等"],
      ["lt", ui.predictionSubject + "更少"],
    ]
      .map(
        ([k, v]) =>
          `<option value="${k}" ${prediction === k ? "selected" : ""}>${v}</option>`,
      )
      .join(
        "",
      )}</select><p class="help">运行时留存当前预测。</p><button class="btn gold" data-view="design">去设计实验</button>`;
  }
  function design() {
    return `<h2>设置对照变量</h2><div class="control-line"><label class="field-label" for="parameters">${ui.inputName}</label><input id="parameters" ${'type="' + ui.inputType + '"'} value="${esc(ui.inputValue(cfg))}"><small>${ui.inputHint}</small></div><label class="field-label" for="variant">${ui.variantName}</label><select id="variant">${[first, second].map((k) => `<option value="${k}" ${cfg[optionKey] === k ? "selected" : ""}>${labels[k]}</option>`).join("")}</select><div class="source-preview"><span>${ui.codeLabel}</span><pre id="code-preview"></pre></div><div class="actions"><button class="btn gold" data-run="one">${icon("play")}运行本组</button><button class="btn outline" data-run="pair">运行两组对照</button></div>`;
  }
  function history() {
    const r = runs.find((x) => x.id === selected) || runs[0];
    return `<h2>运行记录</h2>${r ? `<label class="field-label" for="history-run">选择一次运行</label><select id="history-run">${runs.map((x) => `<option value="${x.id}" ${r.id === x.id ? "selected" : ""}>${esc(title(x))}</option>`).join("")}</select>${snapshot(r)}<button class="btn outline" data-rerun="${r.id}">用这组参数再试</button>` : '<p class="empty">本机还没有运行记录。</p><button class="btn gold" data-view="design">打开实验设计</button>'}`;
  }
  function comparison() {
    if (runs.length < 2)
      return `<h2>对照诊断</h2><p>选择两次运行，即可比较。</p><button class="btn gold" data-run="pair">用当前参数跑对照</button>`;
    const a = runs.find((x) => x.id === ids[0]) || runs[1],
      b = runs.find((x) => x.id === ids[1]) || runs[0];
    ids = [a.id, b.id];
    const base = ui.sameInput(a.config, b.config);
    const isolated =
      base &&
      a.config[optionKey] !== b.config[optionKey] &&
      a.version === b.version;
    const left = [a, b].find((r) => r.config[optionKey] === ui.baseline),
      right = [a, b].find((r) => r !== left);
    const diff = isolated ? metric(left) - metric(right) : 0;
    const measured = diff > 0 ? "gt" : diff === 0 ? "eq" : "lt";
    const comparablePrediction =
      a.prediction &&
      a.prediction === b.prediction &&
      a.hypothesis === b.hypothesis;
    const verdict = !isolated
      ? "证据不足"
      : !comparablePrediction
        ? "本组实测"
        : a.prediction === measured
          ? "实测支持预测"
          : "实测与预测不同";
    const evidence = !isolated
      ? "保持输入相同。只改一个变量。"
      : ui.explain(metric(left), metric(right));
    return `<h2>对照诊断</h2><figure class="metric-chart"><figcaption>${metricLabel}对照</figcaption>${[a, b].map((r, i) => `<div><span>记录 ${i ? "B" : "A"}</span><i><b style="width:${(100 * metric(r)) / Math.max(1, metric(a), metric(b))}%"></b></i><strong>${esc(metric(r))}</strong></div>`).join("")}</figure><div class="comparison">${[a, b].map((r, i) => `<section><label class="field-label" for="compare-${i}">记录 ${i ? "B" : "A"}</label><select id="compare-${i}" data-compare="${i}">${runs.map((x) => `<option value="${x.id}" ${x.id === r.id ? "selected" : ""}>${esc(title(x))}</option>`).join("")}</select>${snapshot(r)}</section>`).join("")}</div><div class="diagnosis"><small>基于运行记录</small><h3>${verdict}</h3><p>${evidence}</p>${isolated && comparablePrediction ? `<p>原预测 · ${esc({ gt: ui.predictionSubject + "更多", lt: ui.predictionSubject + "更少", eq: "两组相等" }[a.prediction])}</p>` : ""}<p class="help">${isolated ? "结论限于本次输入。" : "选同版引擎的两组结果。"}</p></div><button class="btn outline" data-extend>${icon("plus")}试个新条件</button>`;
  }
  function render(focus = false) {
    if (disposed) return;
    main.innerHTML = `<section class="workbench"><div class="wrap"><a class="back" href="#/experiments">实验中心 / 工作台</a><div class="bench-head"><div><p class="rubric"><span></span>${lab.source} · 工作台</p><h1>${lab.title}</h1></div><div class="bench-source">${labFigure(lab)}<div><small>执行引擎</small><b>${esc(engine.version)}</b><a class="text-link" href="#/read/${lab.resource}">查阅关联资料</a></div></div></div><nav class="bench-tabs" aria-label="工作区">${Object.entries(
      views,
    )
      .map(
        ([v, label]) =>
          `<button data-view="${v}" aria-pressed="${view === v}">${label}</button>`,
      )
      .join(
        "",
      )}</nav><div class="bench-grid"><div class="bench-panel" id="bench-panel" tabindex="-1">${view === "design" ? design() : view === "history" ? history() : view === "compare" ? comparison() : "<h2>想法与猜想</h2>" + noteForm()}<div role="status" id="run-progress">${esc(msg)}</div></div><aside class="bench-aside"><div class="section-label">探究手记</div><h3>当前问题</h3><p>${esc(question) || "还没写问题。"}</p><h3>我的猜想</h3><p>${esc(hypothesis) || "写下你期待的结果。"}</p><button data-view="notes" class="text-link">编辑想法与猜想</button><hr><h3>输入样本</h3><p>${ui.sample}</p><details><summary>设计建议</summary><p>${ui.guide}</p></details><button class="continue" data-run="pair">${icon("play")}用当前参数跑对照</button></aside></div></div></section>`;
    if (view === "design") updatePreview();
    if (focus)
      main.querySelector("#bench-panel").focus({ preventScroll: true });
  }
  function configFromUI() {
    const input = main.querySelector("#parameters");
    if (!input) return cfg;
    const variant = main.querySelector("#variant").value,
      raw = input.value.trim();
    return ui.parse(raw, variant);
  }

  function updatePreview() {
    const preview = main.querySelector("#code-preview");
    try {
      const c = configFromUI();
      cfg = c;
      write("config:" + lab.id, c);
      preview.textContent = ui.preview(c);
    } catch (e) {
      preview.textContent = e.message;
    }
  }
  async function run(pair) {
    if (controller) return;
    let active;
    try {
      const c = configFromUI();
      cfg = c;
      active = new AbortController();
      controller = active;
      msg = "正在运行…";
      const stat = main.querySelector("#run-progress");
      stat.innerHTML =
        '正在运行… <button class="text-link" data-cancel>取消</button>';
      main
        .querySelectorAll("[data-run],[data-view],#parameters,#variant")
        .forEach((b) => (b.disabled = true));
      const batch = [];
      for (const variant of pair ? [first, second] : [c[optionKey]]) {
        const result = await runExperiment(
          lab.engineId,
          { ...c, [optionKey]: variant },
          { signal: active.signal },
        );
        if (disposed || active.signal.aborted) return;
        batch.push({
          ...result,
          id: crypto.randomUUID(),
          question,
          hypothesis,
          prediction,
        });
      }
      runs = [...batch.slice().reverse(), ...read(storageKey, [])].slice(0, 40);
      const saved = write(storageKey, runs);
      selected = batch[batch.length - 1].id;
      if (pair) ids = batch.map((x) => x.id);
      view = pair ? "compare" : "history";
      msg = saved ? "运行已存于本机。" : "结果仅在本页可用。";
      render(true);
    } catch (e) {
      if (!disposed) {
        msg = e.name === "AbortError" ? "运行已取消。" : e.message;
        const stat = main.querySelector("#run-progress");
        stat.textContent = msg;
        main
          .querySelectorAll("[data-run],[data-view],#parameters,#variant")
          .forEach((b) => (b.disabled = false));
      }
    } finally {
      if (controller === active) controller = null;
    }
  }
  function click(e) {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-cancel")) {
      controller?.abort();
      return;
    }
    if (controller) return;
    if (b.dataset.view) {
      msg = "";
      view = b.dataset.view;
      render(true);
    } else if (b.dataset.run) void run(b.dataset.run === "pair");
    else if (b.dataset.rerun) {
      const r = runs.find((x) => x.id === b.dataset.rerun);
      cfg = r.config;
      view = "design";
      msg = "已载入这组参数。";
      render(true);
    } else if (b.hasAttribute("data-extend")) {
      cfg = ui.extend(runs.find((x) => x.id === ids[0])?.config || cfg);
      view = "design";
      msg = "已换一组输入。可继续调整。";
      render(true);
    }
  }
  function input(e) {
    const el = e.target;
    if (el.id === "parameters" || el.id === "variant") updatePreview();
    if (el.id === "research-q") {
      question = el.value;
      write("question:" + lab.id, question);
    }
    if (el.id === "hypothesis") {
      hypothesis = el.value;
      write("hypothesis:" + lab.id, hypothesis);
    }
    if (el.id === "prediction") {
      prediction = el.value;
      write("prediction:" + lab.id, prediction);
    }
    if (el.id === "research-q" || el.id === "hypothesis") {
      const ps = main.querySelectorAll(".bench-aside > p");
      ps[0].textContent = question || "还没写问题。";
      ps[1].textContent = hypothesis || "写下你期待的结果。";
    }
  }
  function change(e) {
    const el = e.target;
    if (el.id === "history-run") {
      selected = el.value;
      render();
    } else if (el.dataset.compare !== undefined) {
      ids[Number(el.dataset.compare)] = el.value;
      render();
    }
  }
  main.addEventListener("click", click);
  main.addEventListener("input", input);
  main.addEventListener("change", change);
  render();
  return () => {
    disposed = true;
    controller?.abort();
    main.removeEventListener("click", click);
    main.removeEventListener("input", input);
    main.removeEventListener("change", change);
  };
}
