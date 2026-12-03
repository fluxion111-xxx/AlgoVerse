type Step = readonly [string, string];
const instructions: Record<string, Step[]> = {
  programming: [
    ["先看当前栈帧和变量。猜下一步会改哪个值。","Look at the frame and variables. Predict the next value to change."],
    ["向前走一步。对照高亮的源码行。","Step forward and locate the highlighted source line."],
    ["退回一步。区分共享对象与独立变量。","Step back and distinguish a shared object from a separate variable."],
  ],
  notebook: [
    ["选中示例单元。先预测它的输出。","Select the example cell and predict its output."],
    ["按 Shift+Enter 执行，检查下方输出。","Press Shift+Enter to run the cell. Inspect its output."],
    ["修改一个输入再执行，比较两次结果。","Change one input, rerun and compare the results."],
  ],
  learning: [
    ["看数据点和决策边界。找出分错的区域。","Inspect the data and decision boundary. Find a misclassified region."],
    ["逐轮训练。比较训练损失和测试损失。","Step through training and compare training loss with test loss."],
    ["只改一个条件，再比较同轮数的结果。","Change one setting, reset and compare at the same epoch."],
  ],
  regression: [
    ["沿竖线看数据点到预测线的距离。","Trace the vertical distance from a point to the prediction line."],
    ["固定当前拟合作基线，再移动一个点。","Keep the current fit as a baseline, then move a point."],
    ["比较直线和误差。远端点影响了哪些预测？","Compare the lines and errors. Which predictions changed most?"],
  ],
  "knn-classification": [
    ["在图上移动查询点。观察连接哪些邻居。","Move the query point and inspect the connected neighbors."],
    ["改变 K，数一数两类各有几票。","Change K and count the votes for each class."],
    ["换距离度量，检查预测是否改变。","Change the distance metric and check whether the prediction changes."],
  ],
  "k-means": [
    ["观察初始中心。猜每个点属于哪个簇。","Inspect the initial centers and predict each point’s cluster."],
    ["推进一轮，观察分组和中心的位置。","Advance one iteration and inspect the groups and centers."],
    ["移动初始中心，比较收敛后的分组。","Move an initial center and compare the final clusters."],
  ],
  "gradient-descent": [
    ["看起点。猜下一步的损失会变大还是变小。","Inspect the starting point and predict the next loss."],
    ["向前走一步，比较前后损失。","Advance one step and compare the losses."],
    ["保留基线。改变学习率，再对照轨迹。","Keep a baseline, change the learning rate and compare trajectories."],
  ],
  graphics: [
    ["转动相机。观察哪些物体相互遮挡。","Orbit the camera and inspect which objects obscure others."],
    ["在材质与对照中保存当前画面。","Open Surface & comparison and pin the current frame."],
    ["改变光照或投影，对照边缘和阴影。","Change lighting or projection and compare edges and shadows."],
  ],
  "graphics-practice": [
    ["选择一个模型。拖动画布换视角。", "Choose a model and orbit the view."],
    ["保存对照帧。只改一项材质。", "Pin a frame and change just one material property."],
    ["切换光源和相机。比较轮廓。", "Try another light and camera projection. Compare silhouettes."],
  ],
  git: [
    ["找到当前分支指向的提交。","Find the commit the current branch points to."],
    ["在命令区创建分支并提交，看指针移动。","Create a branch and commit in the command area. Follow the pointers."],
    ["切回主分支并合并，检查共同的父提交。","Switch back and merge. Trace the common parent commit."],
  ],
  "git-index-worktree": [
    ["修改工作树文件，观察哪一列改变。","Edit the working file and identify the changed column."],
    ["暂存后再次编辑。对照文件的两个版本。","Stage the edit and edit again. Compare the two file versions."],
    ["提交并检查 HEAD，确认哪个版本进入仓库。","Commit and inspect HEAD to see which version entered the repository."],
  ],
  events: [
    ["观察各节点时钟，挑选两个事件。","Inspect node clocks and select two events."],
    ["发送消息。先留在传输中，再手动投递。","Send a message, leave it in transit, then deliver it."],
    ["退回一步，改变投递顺序，对照向量。","Step back, change the delivery order and compare vectors."],
  ],
  raft: [
    ["观察节点角色，寻找当前领导者。","Inspect node roles and identify the current leader."],
    ["停止一个节点，推进仿真时间。","Stop a node and advance simulated time."],
    ["对照任期和日志，观察是否重新选主。","Compare terms and logs and check whether a new leader is elected."],
  ],
  compiler: [
    ["选择图中的节点，查看对应源码。","Select a graph node to locate the corresponding source."],
    ["切换控制流，载入分支示例并选择函数。","Switch to Control flow, load the branch example and select a function."],
    ["选择函数调用，修改源码，再看调用位置。","Open Function calls, edit the source and compare call sites."],
  ],
  "syntax-cyk-membership": [
    ["从单字符格子开始，查看匹配的规则。","Start with a single-character cell and inspect its rules."],
    ["逐层增加子串长度，检查可以合并的格子。","Increase span length and inspect which cells can combine."],
    ["更换输入，看起始符号能否推导整串。","Change the input and check whether the start symbol derives it."],
  ],
  structures: [
    ["检查画布中的结构和当前操作。","Inspect the structure and the operation controls on the canvas."],
    ["执行一次操作，暂停并查看中间状态。","Run an operation, pause and inspect the intermediate state."],
    ["改变输入再运行。对照节点或数组的变化。","Change the input and compare the nodes or array positions."],
  ],
  pathfinding: [
    ["画一道障碍，预测哪条路更短。","Add an obstacle and predict the shortest path."],
    ["逐步查看两种算法访问了哪些格子。","Step through the cells visited by the two algorithms."],
    ["比较访问数和路径成本。再封住一条路。","Compare visits and path cost, then block an alternative route."],
  ],
  systems: [
    ["先读甘特图，找到最早运行的进程。","Read the Gantt chart and locate the first process."],
    ["修改一个进程的执行时间，再运行。","Change a process burst time and run the schedule again."],
    ["展开策略对照，比较等待与响应时间。","Open the strategy comparison and compare waiting and response times."],
  ],
  "page-replacement": [
    ["检查下一页号，预测它是否已经在内存中。","Predict whether the next referenced page is already in memory."],
    ["前进一步，对照三个策略中的页框。","Step once and compare the frames across all three policies."],
    ["增加页框，重新比较缺页次数。","Increase the frame count and compare the page faults."],
  ],
  "memory-allocation": [
    ["观察内存条中的连续空块。","Locate the contiguous free regions in the memory bar."],
    ["推进分配和释放，比较两种策略的选择。","Advance allocations and frees and compare the two policies."],
    ["改变请求大小，区分空闲总量与最大空块。","Change a request size and distinguish total free space from the largest hole."],
  ],
  "deadlock-avoidance": [
    ["比较可用资源和待处理的请求。","Compare available resources with the pending request."],
    ["推进试分配，观察哪些进程可以完成。","Advance the trial allocation and inspect which processes can finish."],
    ["修改请求，检查安全序列是否仍然存在。","Change the request and check whether a safe sequence remains."],
  ],
};

export function observationSteps(room: string, task?: string, view?: string, free = false, notebook = false) {
  if (notebook) return instructions.notebook;
  if (room === "graphics" && free) return instructions["graphics-practice"];
  if (room === "events" && free) return instructions.raft;
  return instructions[task ?? ""] ?? instructions[view ?? ""] ?? instructions[room];
}
