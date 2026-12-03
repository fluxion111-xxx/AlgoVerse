(() => {
  const query = new URLSearchParams(location.search);
  const lesson = document.querySelector("#lesson");
  const input = document.querySelector("#input");
  const host = document.querySelector("#visualizer");
  const status = document.querySelector("#status");
  const copy = {
    zh: { recorded: "示例回放", lesson: "实验", input: "输入", recursion: "递归调用", loop: "循环累加", memory: "栈与指针", closure: "闭包读写", loading: "载入实测轨迹…", ready: "切换输入，对比两次运行。", failed: "轨迹加载失败。请重试。" },
    en: { recorded: "Recorded example", lesson: "Lesson", input: "Input", recursion: "Recursive calls", loop: "Loop accumulation", memory: "Stack and pointers", closure: "Lexical closures", loading: "Loading the trace…", ready: "Switch inputs to compare two runs.", failed: "The trace could not be loaded." },
  };
  let language = query.get("avlang") === "en" ? "en" : "zh";
  let phase = "loading", trace, visualizer, request;
  if ([...lesson.options].some((option) => option.value === query.get("lesson"))) lesson.value = query.get("lesson");

  window.avApplyLanguage = (next) => {
    language = next;
    document.documentElement.lang = next === "en" ? "en" : "zh-CN";
    document.querySelectorAll("[data-copy]").forEach((element) => { element.textContent = copy[next][element.dataset.copy]; });
    status.textContent = copy[next][phase];
  };
  window.avExecutionState = () => {
    const index = visualizer?.curInstr;
    const frame = trace?.trace[index];
    return { status: phase, lesson: lesson.value, input: input.value, step: index, line: frame?.line,
      globals: frame?.globals, frames: frame?.stack_to_render.map((item) => ({ function: item.func_name, variables: item.encoded_locals })) };
  };
  async function load() {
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
  lesson.addEventListener("change", load);
  input.addEventListener("change", load);
  void load();
})();
