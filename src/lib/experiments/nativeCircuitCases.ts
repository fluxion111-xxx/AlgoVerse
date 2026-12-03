export const nativeCircuitCases = [
  {
    id: "digital-dff-sampling", space: "circuits", title: "D 触发器的采样与保持", english: "D flip-flop sampling and hold",
    description: "改变 D 和 CLK，观察 Q 在哪个边沿采样。可切换至周期时钟继续观察。",
    englishDescription: "Change D and CLK and watch when Q samples the input. Switch to the oscillator to observe repeated sampling.",
    runtime: "CircuitVerse", path: "circuits/index.html?activity=digital-dff-sampling", topicIds: ["clocked-register"],
    steps: ["先让 AUTO 与 CLK 为 0。把 D 置 1，观察 Q。", "把 CLK 置 1。此时改变 D，观察 Q 是否保持。", "让 CLK 先降后升。再把 AUTO 置 1，观察周期采样。"],
    stepsEn: ["Keep AUTO and CLK at 0. Set D to 1 and inspect Q.", "Raise CLK. Change D while CLK remains high and inspect Q.", "Lower then raise CLK. Set AUTO to 1 to sample with the oscillator."],
  },
  {
    id: "digital-counter-wrap", space: "circuits", title: "两位计数器的回绕与复位", english: "Two-bit counter wraparound and reset",
    description: "用手动脉冲按沿计数，验证两位计数器的回绕，再观察复位与连续时钟。",
    englishDescription: "Count individual clock edges, watch a two-bit counter wrap, then compare reset and continuous clocking.",
    runtime: "CircuitVerse", path: "circuits/index.html?activity=digital-counter-wrap", topicIds: ["clocked-register"],
    steps: ["让 AUTO 与 RESET 为 0。点击 CLK，逐次记录输出。", "从 11 再发一个上升沿。观察是否回到 00。", "在非零状态置 RESET 为 1。清除复位后，开启 AUTO。"],
    stepsEn: ["Keep AUTO and RESET at 0. Toggle CLK and record the count.", "Apply a rising edge at binary 11. Inspect the wrap to 00.", "Assert RESET at a nonzero count. Release it and turn AUTO on."],
  },
] as const;
