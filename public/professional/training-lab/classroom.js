(() => {
  const mode = document.documentElement.dataset.evaluation;
  if (!window.avPlaygroundEvidence) return;
  if (!mode) {
    const counter = document.querySelector("#update-number");
    const update = () => { counter.textContent = window.avPlaygroundEvidence(false).updates; };
    new MutationObserver(update).observe(document.querySelector("#iter-number"), { childList: true });
    window.addEventListener("av-language", event => {
      document.querySelector("#batch-updates .label").textContent = event.detail === "en" ? "Updates" : "更新次数";
    });
    document.querySelector("#batch-updates .label").textContent = new URLSearchParams(location.search).get("avlang") === "en" ? "Updates" : "更新次数";
    document.querySelector("#batch-updates").hidden = false;
    update();
    return;
  }
  document.querySelector('meta[name="viewport"]').content = "width=device-width, initial-scale=1";
  const main = document.querySelector("#evaluation");
  const copy = {
    zh: {
      threshold: "分类阈值与误报漏报", roc: "ROC 与预测排序", pr: "PR 与正例比例",
      source: "分数来自 Playground 留出集。分数未校准。",
      train: "训练 1 轮", trainMore: "训练 10 轮", reset: "重置模型", pin: "固定对照", unpin: "清除对照",
      a: "阈值 A", b: "阈值 B", keep: "保留正例", epoch: "轮数",
      samples: "留出样本", prevalence: "正例比例", area: "ROC 面积", ap: "平均精确率",
      tp: "真正例", fp: "误报", fn: "漏报", tn: "真负例", precision: "精确率", recall: "召回率",
      fpr: "误报率", tpr: "真正率", score: "模型分数", compare: "固定值",
    },
    en: {
      threshold: "Classification thresholds", roc: "ROC and prediction ranking", pr: "Precision–recall and prevalence",
      source: "Scores come from the Playground holdout. They are uncalibrated.",
      train: "Train 1 epoch", trainMore: "Train 10 epochs", reset: "Reset model", pin: "Pin baseline", unpin: "Clear baseline",
      a: "Threshold A", b: "Threshold B", keep: "Keep positives", epoch: "Epoch",
      samples: "Held-out samples", prevalence: "Positive share", area: "ROC AUC", ap: "Average precision",
      tp: "True positives", fp: "False positives", fn: "False negatives", tn: "True negatives", precision: "Precision", recall: "Recall",
      fpr: "False-positive rate", tpr: "True-positive rate", score: "Model score", compare: "Pinned",
    },
  };
  const slider = (key, min, max, value) => `<label><span data-eval-label="${key}"></span><input id="eval-${key}" type="range" min="${min}" max="${max}" value="${value}"></label>`;
  const action = key => `<button type="button" data-eval-action="${key}"></button>`;
  main.innerHTML = `<h1 data-eval-title></h1><p data-eval-source></p>
    <div class="evaluation-controls">${["train", "trainMore", "reset", "pin"].map(action).join("")}</div>
    <div class="evaluation-body">
      <section class="evaluation-plot"><h2 data-eval-plot-title></h2><svg role="img" viewBox="0 0 500 240"></svg>
        <p><output id="eval-summary"></output></p><p id="eval-baseline" hidden></p>
      </section>
      <aside><div class="evaluation-controls">${slider("a", 0, 100, 50)}${slider("b", 0, 100, 70)}${mode === "pr" ? slider("keep", 5, 100, 100) : ""}</div>
        <div id="eval-matrices"></div>
      </aside>
    </div>`;
  const get = selector => main.querySelector(selector);
  const plot = d3.select(get("svg"));
  const x = d3.scale.linear().domain([0, 1]).range([60, 470]);
  const y = d3.scale.linear().domain([0, 1]).range([191, 16]);
  const percent = value => value == null ? "—" : `${(value * 100).toFixed(1)}%`;
  let language = new URLSearchParams(location.search).get("avlang") === "en" ? "en" : "zh";
  let pinned;
  let evidence;
  let busy = false;
  let selected = null;

  function metrics(tp, fp, positives, negatives) {
    return {
      tp, fp, fn: positives - tp, tn: negatives - fp,
      tpr: positives ? tp / positives : null,
      fpr: negatives ? fp / negatives : null,
      precision: tp + fp ? tp / (tp + fp) : null,
    };
  }

  function evaluate(samples, a, b, keep) {
    let seen = 0;
    // Keep the model scores fixed. Sample by original order, before sorting by score.
    const population = samples.filter(sample => !sample.label || ((++seen * 73) % 100) < keep);
    const positives = population.filter(sample => sample.label).length;
    const negatives = population.length - positives;
    const sorted = [...population].sort((left, right) => right.score - left.score);
    const curve = [metrics(0, 0, positives, negatives)];
    let tp = 0, fp = 0, auc = 0, ap = 0;
    for (let i = 0; i < sorted.length;) {
      const score = sorted[i].score;
      do {
        if (sorted[i].label) tp++;
        else fp++;
        i++;
      } while (sorted[i]?.score === score);
      const previous = curve.at(-1);
      const point = metrics(tp, fp, positives, negatives);
      if (positives && negatives) auc += (point.fpr - previous.fpr) * (point.tpr + previous.tpr) / 2;
      if (positives) ap += (point.tpr - previous.tpr) * point.precision;
      curve.push(point);
    }
    const atThreshold = threshold => {
      const predicted = population.filter(sample => sample.score >= threshold);
      const correct = predicted.filter(sample => sample.label).length;
      return metrics(correct, predicted.length - correct, positives, negatives);
    };
    return {
      population, curve, auc: positives && negatives ? auc : null, ap: positives ? ap : null,
      prevalence: population.length ? positives / population.length : null,
      a: atThreshold(a), b: atThreshold(b),
    };
  }

  function renderPlot(result, a, b, t) {
    plot.selectAll("*").remove();
    plot.attr("aria-label", t[mode]);
    const chart = plot.append("g");
    chart.append("path").attr("class", "evaluation-axis").attr("d", "M60 16V191H470");
    const label = (text, left, top) => chart.append("text").attr("class", "evaluation-score-label").attr("x", left).attr("y", top).text(text);
    label("0", 51, 207);
    label("1", 470, 207);
    if (mode === "threshold") {
      label(t.score, 215, 229);
      chart.selectAll(".score").data(result.population).enter().append("circle").attr("class","score")
        .attr("cx", d => x(d.score)).attr("cy", (d, i) => y((d.label ? 0.58 : 0.14) + (i % 13) / 45))
        .attr("r", (d, i) => i === selected ? 5 : 3)
        .attr("fill", d => d.label ? "#366449" : "#fff9e9").attr("stroke", "#46654f")
        .on("click", (_, i) => { selected = i; render(); })
        .append("title").text(d => `${d.score.toFixed(4)} · ${d.label ? t.tp + "/" + t.fn : t.tn + "/" + t.fp}`);
      for (const [tag, value] of [["A", a], ["B", b]]) {
        chart.append("path").attr("class", tag === "A" ? "evaluation-pinned" : "evaluation-axis")
          .attr("d", `M${x(value)} 20V191`);
        label(tag, x(value) + 4, 29);
      }
      return;
    }
    const roc = mode === "roc";
    label("1", 43, 20);
    label(roc ? t.fpr : t.recall, 190, 230);
    label(roc ? t.tpr : t.precision, 67, 12);
    const line = d3.svg.line().defined(point => point.tpr != null && (!roc || point.fpr != null))
      .x(point => x(roc ? point.fpr : point.tpr)).y(point => y(roc ? point.tpr : point.precision ?? 1));
    if (result.prevalence != null) chart.append("path").attr("class", "evaluation-reference")
      .attr("d", roc ? "M60 191L470 16" : `M60 ${y(result.prevalence)}H470`);
    if (pinned) chart.append("path").attr("class", "evaluation-pinned").attr("d", line(pinned.curve));
    chart.append("path").attr("class", "evaluation-line").attr("d", line(result.curve));
    for (const [key, marker] of [["A", result.a], ["B", result.b]]) {
      const left = roc ? marker.fpr : marker.tpr;
      const top = roc ? marker.tpr : marker.precision;
      if (left != null && top != null) {
        chart.append("circle").attr("class", "evaluation-marker").attr("cx", x(left)).attr("cy", y(top)).attr("r", 4);
        label(key, x(left) + 7, y(top) - 4);
      }
    }
  }

  function render() {
    if (!evidence?.samples) return;
    const t = copy[language];
    const a = get("#eval-a").value / 100;
    const b = get("#eval-b").value / 100;
    const keep = Number(get("#eval-keep")?.value ?? 100);
    const result = evaluate(evidence.samples, a, b, keep);
    get("[data-eval-title]").textContent = t[mode];
    get("[data-eval-source]").textContent = t.source;
    get("[data-eval-plot-title]").textContent = t[mode === "threshold" ? "score" : mode];
    for (const element of main.querySelectorAll("[data-eval-action]")) {
      const key = element.dataset.evalAction;
      element.textContent = t[key === "pin" && pinned ? "unpin" : key];
      element.disabled = busy;
    }
    for (const [key, value] of [["a", a], ["b", b], ["keep", keep / 100]]) {
      const label = get(`[data-eval-label="${key}"]`);
      if (label) label.textContent = `${t[key]} · ${percent(value)}`;
    }
    get("#eval-matrices").innerHTML = ["a", "b"].map(key => {
      const values = result[key];
      const cell = id => `<td>${t[id]}<strong data-outcome="${id}">${values[id]}</strong></td>`;
      return `<table class="evaluation-matrix" data-threshold="${key}"><caption>${t[key]}</caption>
        <tbody><tr>${cell("tp")}${cell("fn")}</tr><tr>${cell("fp")}${cell("tn")}</tr></tbody></table>
        <p>${t.precision} ${percent(values.precision)} · ${t.recall} ${percent(values.tpr)}</p>`;
    }).join("");
    const statistics = r => `${t.prevalence} ${percent(r.prevalence)} · ${t.area} ${percent(r.auc)} · ${t.ap} ${percent(r.ap)}`;
    get("#eval-summary").textContent = `${t.epoch} ${evidence.epoch} · ${t.samples} ${result.population.length} · ${statistics(result)}`;
    const baseline = get("#eval-baseline");
    baseline.hidden = !pinned;
    baseline.textContent = pinned ? `${t.compare} · ${t.epoch} ${pinned.epoch} · ${statistics(pinned)} · ${t.b} ${percent(pinned.thresholdB)} · ${t.precision} ${percent(pinned.b.precision)}` : "";
    renderPlot(result, a, b, t);
    window.avEvaluationEvidence = () => ({
      mode, thresholdA: a, thresholdB: b, retainedPositivePercent: keep,
      holdout: evidence.testSize, scored: result.population.length,
      auc: result.auc, averagePrecision: result.ap, prevalence: result.prevalence,
      matrixA: result.a, matrixB: result.b,
      pinned: pinned && { epoch: pinned.epoch, auc: pinned.auc, averagePrecision: pinned.ap, prevalence: pinned.prevalence },
    });
    return { ...result, epoch: evidence.epoch, thresholdB: b };
  }

  const read = () => { evidence = window.avPlaygroundEvidence(true); };
  main.addEventListener("input", render);
  main.addEventListener("click", async event => {
    const action = event.target.dataset.evalAction;
    if (!action || busy) return;
    if (action === "pin") {
      pinned = pinned ? undefined : render();
    } else if (action === "reset") {
      document.querySelector("#reset-button").click();
      selected = null;
      read();
    } else {
      busy = true;
      render();
      const count = action === "trainMore" ? 10 : 1;
      try {
        for (let index = 0; index < count; index++) {
          if (index > 0) await new Promise(resolve => requestAnimationFrame(resolve));
          document.querySelector("#next-step-button").click();
          read();
          render();
        }
      } finally {
        busy = false;
      }
    }
    render();
  });
  window.addEventListener("av-language", event => { language = event.detail === "en" ? "en" : "zh"; render(); });
  new MutationObserver(() => {
    if (!busy && Number(document.querySelector("#iter-number").textContent.replaceAll(",", "")) !== evidence.epoch) {
      read();
      render();
    }
  }).observe(document.querySelector("#iter-number"), { childList: true });
  read();
  render();
  main.hidden = false;
})();
