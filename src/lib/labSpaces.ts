export const labSpaces = [
  { id: "programming", name: "程序执行", cover: "/lab/laptop.jpg", caption: "单步执行，跟踪变量。" },
  { id: "circuits", name: "数字电路", cover: "/phase-two/board.webp", caption: "连接逻辑门，观察信号。" },
  { id: "database", name: "数据库", cover: "/phase-two/storage.webp", caption: "写下查询，检验执行计划。" },
  { id: "learning", name: "模型训练", cover: "/cinema-assets/visual-assets/robotics.webp", caption: "改变样本，测量误差。" },
  { id: "graphics", name: "图形渲染", cover: "/phase-two/gpu.webp", caption: "移动相机，测量投影。" },
  { id: "git", name: "版本控制", cover: "/cinema-assets/cinema/media/collaboration.webp", caption: "提交文件，移动分支。" },
  { id: "events", name: "消息与时钟", cover: "/phase-one/server-workbench.webp", caption: "手动投递，追踪因果。" },
  { id: "compiler", name: "源码分析", cover: "/cinema-assets/cinema/media/developer.webp", caption: "拆开词元，检查语法树。" },
  {
    id: "structures",
    name: "算法与结构",
    cover: "/cinema-assets/visual-assets/cs-study.webp",
    caption: "改变输入，比较算法轨迹。",
  },
  { id: "systems", name: "资源调度", cover: "/phase-two/processor.webp", caption: "分配内存，调度进程。" },
  { id: "networks", name: "网络传输", cover: "/phase-two/switch.webp", caption: "调整链路，回放数据包。" },
] as const;
export const getLabSpace = (id: string) => labSpaces.find((s) => s.id === id);
