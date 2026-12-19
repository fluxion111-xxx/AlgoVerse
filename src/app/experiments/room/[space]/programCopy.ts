export const programCopy = {
  zh: {
    title: "自由编程工作台", language: "编程语言", editor: "源代码", compile: "编译检查", pythonCompile: "语法检查", run: "运行", debug: "调试运行", stop: "停止",
    input: "标准输入", inputHint: "程序读取这里的文本。", output: "输出", error: "错误输出", diagnostics: "编译诊断", emptyOutput: "这里会显示程序结果。",
    trace: "单步检查", stack: "调用栈", stepBack: "上一步", stepNext: "下一步", stepSelect: "选择调试步骤", variables: "变量", memory: "内存",
    address: "地址", object: "对象编号", pointsTo: "指向", none: "本帧没有可见变量。", noMemory: "本步暂无可显示的地址。",
    firstTrace: "点「调试运行」查看调用栈。", frameLabel: "行", beforeLine: "阴影标出下一条语句。", pythonMemory: "相同编号表示同一对象。", nativeMemory: "地址来自本轮 GDB。未初始化的值可能不确定。",
    introduction: "先试运行一遍", introRun: "点「调试运行」，查看调用栈。", introEdit: "换一个输入，再运行。", introStep: "按步看栈帧和变量的变化。", explainStack: "调用栈记录正在执行的函数。", explainMemory: "地址能帮你找出指针指向哪里。", close: "收起引导",
    ready: "等待运行", running: "正在运行…", stopped: "实验已停止。", ok: "执行完成", checked: "检查通过", "compile-error": "编译或语法有误。", "runtime-error": "运行出错。", limit: "达到时间或步数上限。", "runner-error": "运行器未能返回结果。",
    unavailable: "本地运行器未就绪。", setup: "在项目目录运行 npm run program:prepare。", "local-only": "C/C++ 原生编译运行仅限本地安全容器；公网环境可直接切换至 Python 在浏览器沙箱中运行与单步调试。", busy: "运行器正忙，请稍后再试。", invalid: "请检查代码和输入长度。", resultLimit: "本轮最多采集 180 步。", notes: "术语与限制",
    environment: "执行环境", stdinPlace: "例 4", runtime: "引擎用时", noSteps: "本轮没有可用的调试步骤。",
  },
  en: {
    title: "Programming workbench", language: "Programming language", editor: "Source code", compile: "Compile check", pythonCompile: "Syntax check", run: "Run", debug: "Run debugger", stop: "Stop",
    input: "Standard input", inputHint: "Text the program reads.", output: "Output", error: "Standard error", diagnostics: "Compiler diagnostics", emptyOutput: "Program results appear here.",
    trace: "Step through", stack: "Call stack", stepBack: "Previous step", stepNext: "Next step", stepSelect: "Select debug step", variables: "Variables", memory: "Memory",
    address: "Address", object: "Object ID", pointsTo: "Points to", none: "No visible variables in this frame.", noMemory: "This step has no addresses to show.",
    firstTrace: "Run the debugger to see the stack.", frameLabel: "Line", beforeLine: "The shaded line is next.", pythonMemory: "Matching IDs show the same object.", nativeMemory: "GDB reads these addresses. Uninitialized values can vary.",
    introduction: "Try a run first", introRun: "Run the debugger to see the call stack.", introEdit: "Change the input and run again.", introStep: "Step through frames and variable changes.", explainStack: "The call stack lists active functions.", explainMemory: "An address shows what a pointer refers to.", close: "Close guide",
    ready: "Ready", running: "Running…", stopped: "Run stopped.", ok: "Run complete", checked: "Check passed", "compile-error": "Compilation or syntax error.", "runtime-error": "Runtime error.", limit: "Time or step limit reached.", "runner-error": "The runner returned no result.",
    unavailable: "The local runner is unavailable.", setup: "Run npm run program:prepare from the project folder.", "local-only": "Native C/C++ execution requires the local container runner; switch to Python to run and debug live in the browser sandbox.", busy: "The runner is busy. Try again shortly.", invalid: "Check the code and input lengths.", resultLimit: "Each run captures up to 180 steps.", notes: "Terms and limits",
    environment: "Execution environment", stdinPlace: "Example: 4", runtime: "Engine time", noSteps: "This run produced no debug steps.",
  },
} as const;
