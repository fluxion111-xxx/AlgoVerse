(() => {
  if (new URLSearchParams(location.search).get("practice") !== "1") return;
  const features = ["x", "y", "xSquared", "ySquared", "xTimesY", "sinX", "sinY"];
  const flags = [...features, "showTestData", "discretize", "initZero"];
  const choices = {
    activation: ["tanh", "relu", "linear", "sigmoid"], regularization: ["none", "L1", "L2"],
    problem: ["classification", "regression"], dataset: ["circle", "xor", "gauss", "spiral"], regDataset: ["reg-plane", "reg-gauss"],
  };
  const ranges = { batchSize: [1, 30], learningRate: [.00001, 10], regularizationRate: [0, 10], noise: [0, 50], percTrainData: [10, 90] };
  const validNumber = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
  function settings(source) {
    if (typeof source !== "string" || source.length > 2000) throw Error("Invalid settings");
    const hash = new URLSearchParams(source);
    const clean = new URLSearchParams();
    for (const [key, value] of hash) {
      if (Object.hasOwn(choices, key) && choices[key].includes(value)) clean.set(key, value);
      if (flags.includes(key) && ["true", "false"].includes(value)) clean.set(key, value);
      if (Object.hasOwn(ranges, key) && value.trim() && validNumber(Number(value), ...ranges[key])) clean.set(key, value);
      if (key === "networkShape" && /^(?:[1-8](?:,[1-8]){0,5})?$/.test(value)) clean.set(key, value);
      if (key === "seed" && /^[0-9a-z_.-]{1,32}$/i.test(value)) clean.set(key, value);
    }
    return clean;
  }
  function points(rows, problem) {
    if (rows === null) return null;
    if (!Array.isArray(rows) || rows.length < 10 || rows.length > 1200) throw Error("Set 10–1200 samples");
    return rows.map(row => {
      if (!row || !validNumber(row.x, -6, 6) || !validNumber(row.y, -6, 6) ||
          !validNumber(row.label, -1, 1) || (problem === "classification" && Math.abs(row.label) !== 1)) throw Error("Invalid sample");
      return { x: row.x, y: row.y, label: row.label };
    });
  }
  function snapshot(data) {
    const config = settings(data?.hash);
    const rows = points(data.custom, config.get("problem") ?? "classification");
    const shape = [
      features.filter(key => config.get(key) === "true").length,
      ...(config.get("networkShape") ?? "4,2").split(",").filter(Boolean).map(Number), 1,
    ];
    if (!Array.isArray(data.layers) || data.layers.length !== shape.length ||
        !Number.isSafeInteger(data.epoch) || data.epoch < 0 || data.epoch > 1e8 ||
        !Number.isSafeInteger(data.updates) || data.updates < 0 || data.updates > 1e11) throw Error("Invalid run");
    data.layers.forEach((layer, i) => {
      if (!Array.isArray(layer) || layer.length !== shape[i]) throw Error("Invalid layer");
      for (const unit of layer) {
        if (!unit || !validNumber(unit.bias, -1e12, 1e12) || !validNumber(unit.sum, -1e12, 1e12) ||
            !Number.isInteger(unit.count) || !validNumber(unit.count, 0, 1200) ||
            !Array.isArray(unit.weights) || unit.weights.length !== (shape[i - 1] ?? 0)) throw Error("Invalid neuron");
        for (const link of unit.weights) {
          if (!link || !validNumber(link.value, -1e12, 1e12) || !validNumber(link.sum, -1e12, 1e12) ||
              typeof link.dead !== "boolean" || !Number.isInteger(link.count) || !validNumber(link.count, 0, 1200)) throw Error("Invalid weight");
        }
      }
    });
    return { ...data, hash: config.toString(), custom: rows };
  }
  window.avTrainingInput = { points, snapshot };
  if (location.hash) location.hash = settings(location.hash.slice(1)).toString();

  window.addEventListener("DOMContentLoaded", () => {
    const editor = document.createElement("details");
    editor.className = "playground-practice-data";
    editor.innerHTML = '<summary></summary><label><span></span><textarea rows="5" maxlength="65000" placeholder="0,0,-1&#10;2,1,1"></textarea></label>' +
      '<div><button type="button" data-load-points></button><button type="button" data-clear-points></button></div><p role="status"></p>';
    document.querySelector("#top-controls").after(editor);
    const box = editor.querySelector("textarea");
    const status = editor.querySelector("p");
    const builtin = editor.querySelector("[data-clear-points]");
    const load = editor.querySelector("[data-load-points]");
    let language = new URLSearchParams(location.search).get("avlang") === "en" ? "en" : "zh";
    const en = () => language === "en";
    function translate() {
      editor.querySelector("summary").textContent = en() ? "Custom dataset" : "自定义数据";
      editor.querySelector("span").textContent = en() ? "10–1200 CSV rows: x,y,label" : "每行 x,y,标签。填 10–1200 行。";
      load.textContent = en() ? "Use these points" : "使用这些点";
      builtin.textContent = en() ? "Use built-in dataset" : "恢复内置数据";
    }
    function update() {
      const custom = window.avPlaygroundPractice?.custom();
      const noise = document.getElementById("noise");
      noise.disabled = Boolean(custom);
      builtin.disabled = !custom;
      status.textContent = custom ? (en() ? `${custom.length} custom samples. Noise is off.` : `${custom.length} 个自填样本。不加噪声。`) : "";
    }
    load.onclick = () => {
      try {
        const rows = box.value.trim().split(/\r?\n/).filter(line => line.trim()).map(line => {
          const parts = line.split(",").map(value => value.trim());
          if (parts.length !== 3 || parts.some(value => !value)) throw Error("Invalid row");
          return { x: Number(parts[0]), y: Number(parts[1]), label: Number(parts[2]) };
        });
        window.avPlaygroundPractice.setPoints(rows);
        update();
      } catch { status.textContent = en() ? "Check the rows. Bounds: x/y ±6, label ±1. Use −1 or 1 for classification." : "请检查行数、坐标和标签。分类标签填 -1 或 1。"; }
    };
    builtin.onclick = () => { window.avPlaygroundPractice.setPoints(null); update(); };
    window.addEventListener("av-language", event => { language = event.detail === "en" ? "en" : "zh"; translate(); update(); });
    window.addEventListener("av-training-data", () => { update(); });
    translate();
    update();
  }, { once: true });
})();
