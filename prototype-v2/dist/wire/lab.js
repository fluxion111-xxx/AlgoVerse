import { esc, labs, findMatches } from "../common.js";
import { engines, runExperiment } from "../engine.js";
import { resources } from "../resources.js";
import { presentations } from "../presentations.js";
import { getLocal, saveLocal } from "./state.js";
function grid(columns, rows) {
  return `<div class="table-scroller"><table><thead><tr>${columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${v === null ? "<i>NULL</i>" : esc(v)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${columns.length}">没有符合条件的行</td></tr>`}</tbody></table></div>`;
}
function chips(rows) {
  return `<div class="tokens">${rows.map(([id, value]) => `<span><small>${esc(String.fromCharCode(64 + id))}</small><b>${esc(value)}</b></span>`).join("")}</div>`;
}
export function renderLab(root, id, query) {
  const lab = labs.find((l) => l.id === id) || labs[0],
    join = lab.id === "join",
    ui = presentations[lab.engineId],
    engine = engines[lab.engineId],
    key = lab.id;
  let cfg = getLocal("input:" + key, ui.inputValue(engine.defaultConfig));
  if (!join && query.has("values")) {
    const incoming = query.get("values");
    try {
      ui.parse(incoming, "left");
      cfg = incoming;
    } catch {}
  }
  let controller = null,
    disposed = false;
  const origin = resources.find(
    (r) => r.id === query.get("from") && r.experiment === key,
  );
  root.innerHTML = `<div class="laboratory"><header class="lab-title"><div><small>计算实验室</small><h1>样本台</h1></div><nav aria-label="选择实验">${labs.map((l) => `<a href="#/lab/${l.id}" ${l === lab ? 'aria-current="page"' : ""}>${l.id === "join" ? "SQL 左连接" : "稳定归并"}</a>`).join("")}</nav></header><div class="lab-links"><button id="jump-idea">写下想法</button><button id="jump-history">回看记录</button></div>
 <div class="bench"><section class="spec"><div class="strip"><h2>输入样本</h2><small>${join ? "关系表" : "带编号的记录"}</small></div><div id="sample"></div>
 <div class="variable"><label for="parameter">${ui.inputName}</label><input id="parameter" type="${join ? "number" : "text"}" ${join ? 'min="0" max="100"' : ""}><small>${ui.inputHint}</small></div><div class="condition"><small>对照变量</small><strong>${ui.variantName}</strong><p>A　${ui.caption[ui.variants[0]]}<br>B　${ui.caption[ui.variants[1]]}</p></div>
 <details class="hyp"><summary>先记一个猜想</summary><label>我的猜想<textarea id="hyp" maxlength="600"></textarea></label><label>预测 A 相比 B<select id="predict"><option value="">暂不预测</option><option value="gt">更多</option><option value="eq">相等</option><option value="lt">更少</option></select></label></details>
 <p id="adopted"></p><button class="primary" id="run">运行两组对照</button><button id="cancel" hidden>取消运行</button><p id="status" role="status"></p></section>
 <section class="evidence"><div class="strip"><h2>运行证据</h2><small>${esc(engine.version)}</small></div><div id="evidence"></div></section></div>
 <div class="lab-bottom"><section><h2>自由想法</h2><form id="idea-form"><label>想验证什么？<textarea id="idea" maxlength="400" placeholder="例如，空值会留下吗？"></textarea></label><div class="idea-actions"><button>匹配已有模板</button><button type="button" id="inspire">取一个灵感</button></div></form><div id="match" aria-live="polite"></div></section>
 <section><h2 id="history-heading" tabindex="-1">本机实验档案</h2><div id="records"></div><a href="#/library/${origin?.id || lab.resource}">${origin ? "返回所读知识点" : "查阅关联知识点"}</a></section></div></div>`;
  const $ = (s) => root.querySelector(s),
    input = $("#parameter"),
    evidence = $("#evidence"),
    status = $("#status"),
    run = $("#run"),
    cancel = $("#cancel"),
    idea = $("#idea"),
    hyp = $("#hyp"),
    predict = $("#predict");
  $("#jump-idea").onclick = () => idea.focus();
  $("#jump-history").onclick = () => $("#history-heading").focus();
  function adopted() {
    const q = getLocal("adopted:" + key, "");
    $("#adopted").textContent = q ? "当前问题 · " + q : "";
  }
  adopted();
  input.value = cfg;
  hyp.value = getLocal("hyp:" + key, "");
  predict.value = getLocal("predict:" + key, "");
  idea.value = getLocal("idea", "");
  saveLocal("last-lab", key);
  function sample() {
    if (join) {
      $("#sample").innerHTML = `<div class="tables"><div><h3>学生</h3>${grid(
        ["id", "姓名"],
        [
          [1, "林一"],
          [2, "周宁"],
          [3, "何晴"],
        ],
      )}</div><div><h3>成绩</h3>${grid(
        ["学生 id", "分数"],
        [
          [1, 88],
          [2, 45],
        ],
      )}</div></div>`;
      return;
    }
    try {
      const v = ui.parse(input.value.trim(), "left").values;
      $("#sample").innerHTML = chips(v.map((n, i) => [i + 1, n]));
    } catch {
      $("#sample").textContent = "输入有效序列后显示样本。";
    }
  }
  function blank() {
    evidence.innerHTML = `<div class="empty-grid"><h3>比较${ui.metricLabel}</h3><p>${join ? "同一批学生，同一个阈值。" : "同一组键值，同一组编号。"}<br>只改变一个条件。</p><span>等待运行</span></div>`;
  }
  function show(pair) {
    const a = ui.metric(pair.runs[0]),
      b = ui.metric(pair.runs[1]);
    const observed = a > b ? "gt" : a < b ? "lt" : "eq";
    evidence.innerHTML = `<div class="result-title"><span>${esc(pair.title)}</span><small>${esc(pair.input)}</small></div><div class="pair">${pair.runs.map((r, i) => `<section><small>${i ? "B" : "A"} · ${esc(ui.caption[ui.variants[i]])}</small><h3>${ui.metric(r)} <small>${ui.metricLabel}</small></h3>${join ? grid(r.columns, r.rows) : chips(r.rows)}</section>`).join("")}</div><div class="verdict"><strong>${pair.prediction ? (pair.prediction === observed ? "本次结果支持预测" : "本次结果偏离预测") : "本次观察"}</strong><p>${join ? ui.explain(a, b) : ui.explain(b, a)}</p>${pair.hypothesis ? `<p>原猜想 · ${esc(pair.hypothesis)}</p>` : ""}<small>结论限于这组输入。</small></div><details><summary>查看计算依据</summary>${pair.runs.map((r, i) => `<h4>${i ? "B" : "A"}</h4><pre>${esc(r.sql || r.steps.join("\n"))}</pre>`).join("")}</details><button id="extend">换一个样本条件</button>`;
    $("#extend").onclick = () => {
      input.value = ui.inputValue(ui.extend(pair.runs[0].config));
      input.dispatchEvent(new Event("input"));
      input.focus();
    };
  }
  function history() {
    const pairs = getLocal("pairs:" + key, []);
    $("#records").innerHTML =
      pairs
        .map(
          (r, i) =>
            `<button class="history-entry" data-pair="${i}"><b>${esc(r.title)}</b><small>${esc(new Date(r.runs[0].completedAt).toLocaleString("zh-CN"))}</small></button>`,
        )
        .join("") || "<p>运行后可回看参数与结果。</p>";
    root.querySelectorAll("[data-pair]").forEach(
      (b) =>
        (b.onclick = () => {
          if (controller) return;
          const p = pairs[+b.dataset.pair];
          input.value = p.input;
          saveLocal("input:" + key, p.input);
          hyp.value = p.hypothesis || "";
          predict.value = p.prediction || "";
          sample();
          show(p);
          evidence.scrollIntoView({ block: "nearest" });
          status.textContent = "已打开运行记录";
        }),
    );
  }
  input.oninput = () => {
    saveLocal("input:" + key, input.value);
    sample();
    blank();
    status.textContent = "";
  };
  hyp.oninput = () => saveLocal("hyp:" + key, hyp.value);
  predict.onchange = () => saveLocal("predict:" + key, predict.value);
  run.onclick = async () => {
    if (controller) return;
    let conf;
    try {
      conf = ui.parse(input.value.trim(), ui.variants[0]);
    } catch (e) {
      status.textContent = e.message;
      return;
    }
    const active = new AbortController();
    controller = active;
    run.disabled = input.disabled = hyp.disabled = predict.disabled = true;
    cancel.hidden = false;
    const title = getLocal("adopted:" + key, "") || lab.title,
      hypothesis = hyp.value,
      prediction = predict.value;
    status.textContent = "正在运行…";
    blank();
    try {
      const runs = [];
      for (const variant of ui.variants) {
        runs.push(
          await runExperiment(
            lab.engineId,
            { ...conf, [ui.variantKey]: variant },
            { signal: active.signal },
          ),
        );
      }
      if (disposed || active.signal.aborted) return;
      const pair = { title, input: input.value, hypothesis, prediction, runs };
      saveLocal(
        "pairs:" + key,
        [pair, ...getLocal("pairs:" + key, [])].slice(0, 20),
      );
      show(pair);
      history();
      status.textContent = "两组运行完成。";
    } catch (e) {
      if (!disposed)
        status.textContent =
          e.name === "AbortError" ? "本次运行已取消。" : e.message;
    } finally {
      controller = null;
      if (!disposed) {
        run.disabled = input.disabled = hyp.disabled = predict.disabled = false;
        cancel.hidden = true;
      }
    }
  };
  cancel.onclick = () => controller?.abort();
  idea.oninput = () => {
    saveLocal("idea", idea.value);
    $("#match").replaceChildren();
  };
  $("#inspire").onclick = () => {
    idea.value = lab.prompt;
    idea.dispatchEvent(new Event("input"));
    idea.focus();
  };
  $("#idea-form").onsubmit = (e) => {
    e.preventDefault();
    const text = idea.value.trim(),
      found = findMatches(text);
    $("#match").innerHTML = !text
      ? "先写下你的想法。"
      : found.length
        ? `<p>本地关键词匹配</p>${found.map((l) => (l.id === key ? `<button id="matched">使用当前样本台</button>` : `<a data-adopt-lab="${l.id}" href="#/lab/${l.id}">${esc(l.title)}</a>`)).join(" ")}`
        : "暂缺匹配引擎。草稿已保留。";
    if ($("#matched"))
      $("#matched").onclick = () => {
        saveLocal("adopted:" + key, text);
        adopted();
        input.focus();
      };
    root
      .querySelectorAll("[data-adopt-lab]")
      .forEach(
        (link) =>
          (link.onclick = () =>
            saveLocal("adopted:" + link.dataset.adoptLab, text)),
      );
  };
  sample();
  blank();
  history();
  return () => {
    disposed = true;
    controller?.abort();
  };
}
