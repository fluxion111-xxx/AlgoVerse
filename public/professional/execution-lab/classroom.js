(() => {
  const query = new URLSearchParams(location.search);
  const lesson = document.querySelector("#lesson");
  const input = document.querySelector("#input");
  const host = document.querySelector("#visualizer");
  const status = document.querySelector("#status");
  const play = document.querySelector("#replay-play");
  const reset = document.querySelector("#replay-reset");
  const source = document.querySelector("#replay-source");
  const copy = {
    zh: { recorded: "示例回放", lesson: "实验", input: "输入", recursion: "递归调用", loop: "循环累加", memory: "栈与指针", closure: "闭包读写", loading: "载入实测轨迹…", ready: "切换输入，对比两次运行。", failed: "轨迹加载失败。请重试。" },
    en: { recorded: "Recorded example", lesson: "Lesson", input: "Input", recursion: "Recursive calls", loop: "Loop accumulation", memory: "Stack and pointers", closure: "Lexical closures", loading: "Loading the trace…", ready: "Switch inputs to compare two runs.", failed: "The trace could not be loaded." },
  };
  let language = query.get("avlang") === "en" ? "en" : "zh";
  let phase = "loading", trace, visualizer, request;
  let timer;
  copy.zh = {...copy.zh, play:"播放", pause:"暂停", reset:"回到开头", source:"查看源码", hideSource:"收起源码"};
  copy.en = {...copy.en, play:"Play", pause:"Pause", reset:"Rewind", source:"Show code", hideSource:"Hide code"};
  if ([...lesson.options].some((option) => option.value === query.get("lesson"))) lesson.value = query.get("lesson");

  window.avApplyLanguage = (next) => {
    language = next;
    document.documentElement.lang = next === "en" ? "en" : "zh-CN";
    document.querySelectorAll("[data-copy]").forEach((element) => { element.textContent = copy[next][element.dataset.copy]; });
    status.textContent = copy[next][phase];
    play.textContent = copy[next][timer ? "pause" : "play"];
    play.disabled = reset.disabled = phase !== "ready";
    const controls = next === "en"
      ? {jmpFirstInstr:"First",jmpStepBack:"Previous",jmpStepFwd:"Next",jmpLastInstr:"Last"}
      : {jmpFirstInstr:"开头",jmpStepBack:"上一步",jmpStepFwd:"下一步",jmpLastInstr:"结尾"};
    for (const [id,label] of Object.entries(controls)) {
      const button = document.getElementById(id);
      if (button) button.textContent = label;
    }
    for (const [id,text] of Object.entries(next === "en" ? {stackHeader:"Frames",heapHeader:"Objects"} : {stackHeader:"调用帧",heapHeader:"对象"})) {
      const header = host.querySelector("#"+id);
      if (header) header.textContent = text;
    }
  };
  window.avExecutionState = () => {
    const index = visualizer?.curInstr;
    const frame = trace?.trace[index];
    return { status: phase, lesson: lesson.value, input: input.value, step: index, line: frame?.line,
      globals: frame?.globals, frames: frame?.stack_to_render.map((item) => ({ function: item.func_name, variables: item.encoded_locals })) };
  };
  async function load() {
    stop();
    request?.abort();
    const controller = new AbortController();
    request = controller;
    phase = "loading";
    window.avApplyLanguage(language);
    try {
      const response = await fetch(`lessons/${lesson.value}-${input.value}.json`, { credentials: "omit", signal: controller.signal });
      if (!response.ok) throw new Error("Trace unavailable");
      const next = await response.json();
      if (controller.signal.aborted) return;
      host.replaceChildren();
      trace = next;
      visualizer = new window.ExecutionVisualizer(host.id, next, { lang: lesson.value === "closure" ? "js" : "c", codeDivWidth: 450 });
      phase = "ready";
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      phase = "failed";
    }
    window.avApplyLanguage(language);
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = copy[language].play;
  }
  const nextButton = () => document.getElementById("jmpStepFwd");
  function rewind() { document.getElementById("jmpFirstInstr")?.click(); }
  play.onclick = () => {
    if (timer) { stop(); return; }
    if (nextButton()?.disabled) rewind();
    play.textContent = copy[language].pause;
    timer = setInterval(() => {
      const next = nextButton();
      if (!next || next.disabled) { stop(); return; }
      next.click();
    }, 530);
  };
  reset.onclick = () => { stop(); rewind(); };
  source.onclick = () => {
    const visible = host.dataset.showSource !== "true";
    host.dataset.showSource = String(visible);
    source.setAttribute("aria-expanded",String(visible));
    source.dataset.copy = visible ? "hideSource" : "source";
    source.textContent = copy[language][source.dataset.copy];
    visualizer?.redrawConnectors?.();
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  lesson.addEventListener("change", load);
  input.addEventListener("change", load);
  void load();
})();
