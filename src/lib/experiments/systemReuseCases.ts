import type { NativeCase } from "./nativeCaseLibrary";
import type { memoryAllocationEngine } from "./memoryAllocation";
import type { pageReplacementEngine } from "./pageReplacement";

const cpu = [
  ["cpu-convoy-effect","convoy","长任务挡住一串短任务","The FCFS convoy effect","把长任务移到最后到达。对照短任务首响。","Move the long job's arrival behind the short jobs. Compare their first response.","cpu-turnaround-response"],
  ["cpu-idle-gaps","idle-gaps","任务之间的空闲时间","Idle gaps between jobs","拉近到达时间。看空档何时消失。","Move arrivals closer and inspect when the idle intervals disappear.","cpu-turnaround-response"],
  ["cpu-nonpreemptive-priority","priority-blocking","高优任务为何还要等","Blocking under non-preemptive priority","让高优任务提前到达。标出第一次能接手的时刻。","Bring a high-priority job forward and locate the first point when it can run.","cpu-turnaround-response"],
  ["cpu-ready-queue-boundary","arrival-boundary","到达时刻怎样影响就绪队列","An arrival at the time-slice boundary","把 P3 到达从 2 改成 3。对照队首。","Move P3's arrival from 2 to 3. Compare the next process selected.","cpu-time-slices"],
] as const;

const pageCases = {
  "page-r2-stack-inclusion":{title:["LRU 的栈包含关系","Stack inclusion in LRU"],frames:3,pages:[1,2,3,1,4,2,5,1,3,2,4,5],task:["同一前缀比较三框和四框。核对小缓存的驻留集是否始终被包含。","Compare resident sets after the same prefix at capacities three and four."],result:["LRU 小缓存是大缓存的子集。","At each prefix the LRU resident set for three frames is contained in that for four."]},
  "page-r2-no-refresh":{title:["命中是否刷新淘汰顺序","Hits and replacement order"],frames:3,pages:[1,2,3,1,4,1,2],task:["命中页 1 后引入页 4。比较 FIFO 与 LRU 逐出的页。","Hit page one just before a miss; compare FIFO insertion order with LRU recency."],result:["FIFO 命中不刷新入队顺序。","FIFO evicts page one, while the recent hit protects it under LRU."]},
  "page-r2-cold-floor":{title:["首次引用给出的缺页下界","Distinct references and the cold-miss floor"],frames:3,pages:[1,2,3,1,2,4,3,5,4,1,5],task:["数不同页号，再把页框升到五。区分必需缺页与容量缺页。","Count unique pages, raise capacity to five and separate compulsory from capacity faults."],result:["五种页各至少缺页一次。","With five frames only the first reference to each distinct page misses."]},
  "page-scan-pollution": {
    title: ["顺序扫描挤走热点","Sequential scan pollution"], frames: 3, pages: [1,2,1,2,1,2,10,11,12,13,14,1,2,1,2],
    task: ["先找热点，再看扫描后的前两次回访。","Locate the two hot pages, then inspect the first two accesses after the scan."],
    result: ["扫描占满页框。回访可能再缺页。","A sequential scan can evict both hot pages and cause new faults on return."],
  },
  "page-working-set-cliff": {
    title: ["工作集多一页的代价","A working set one page larger than memory"], frames: 3, pages: [1,2,3,4,1,2,3,4,1,2,3,4,1,2,3,4],
    task: ["把页框从 3 改为 4。比较 LRU 缺页。","Raise frames from 3 to 4 and compare LRU faults."],
    result: ["循环的四页一旦放下。预热后全命中。","Once the four-page loop fits, all accesses after warm-up hit."],
  },
  "page-future-distance": {
    title: ["OPT 怎样利用下一次访问","How OPT uses the next access"], frames: 3, pages: [4,2,7,5,4,2,8,4,2,7,8,5],
    task: ["在首次淘汰时暂停。对照后三段页号。","Pause at the first eviction and compare when the residents will next be referenced."],
    result: ["最晚再用的页先被换出。","OPT replaces the resident with the farthest next reference."],
  },
  "page-phase-shift": {
    title: ["热点迁移中的冷启动","Cold misses after a locality shift"], frames: 3, pages: [1,2,3,2,1,3,5,6,7,5,6,7,1,2,3,1,2,3],
    task: ["找两次热点切换。标出缺页簇。","Locate both locality shifts and mark the bursts of faults."],
    result: ["容量够当前阶段。返回旧阶段仍需预热。","Each phase fits on its own, but returning to an evicted phase causes another warm-up."],
  },
} as const;

type Heap = ReturnType<typeof memoryAllocationEngine.preset>;
const alloc = (id: string, size: number): Heap["commands"][number] => ({ action: "alloc", id, size });
const free = (id: string): Heap["commands"][number] => ({ action: "free", id });
const heapCases = {
  "heap-r2-fit-choice":{title:["最适配是否留下可用的大洞","Saving a future large extent"],commands:[alloc("A",7),alloc("B",2),alloc("C",5),alloc("D",2),free("A"),free("C"),alloc("E",5),alloc("F",7)],task:["比较 E 在两个策略中的地址。记录 F 的分配成败。","Inspect placement of E. Compare whether the later seven-unit request succeeds."],result:["先用小洞可留出七格大洞。","Placing E in the five-unit hole preserves seven contiguous units for F."]},
  "heap-r2-exact-split":{title:["精确匹配与残留小块","Exact fit versus a residual splinter"],commands:[alloc("A",6),alloc("B",2),alloc("C",4),alloc("D",4),free("A"),free("C"),alloc("E",4),alloc("F",2)],task:["记录 E 后剩余空洞数。用两格请求检查小块能否再利用。","Count holes after E and use a two-unit request to test the leftover split."],result:["精确匹配保留另一整块。","An exact fit consumes the four-unit hole. First fit leaves two units of the six-unit hole."]},
  "heap-r2-ownership":{title:["重名分配与释放后的标识复用","Allocation identity and lifetime"],commands:[alloc("A",4),alloc("B",3),alloc("A",2),free("A"),free("A"),alloc("A",5)],task:["观察重名申请与二次释放。核对失败操作前后空闲量。","Compare duplicate allocation, redundant free and reusing the name after its lifetime ends."],result:["失败操作不改变内存。","Duplicate allocation and redundant free leave the heap unchanged. A freed name can be reused."]},
  "heap-coalescing": {
    title: ["相邻空块怎样合并","Coalescing adjacent holes"],
    task: ["先释放 A 和 C。再释放夹在中间的 B。","Free A and C, then free B between them."],
    result: ["空闲块从两段并成一段。","Two separated holes merge when the middle allocation is released."],
    commands: [alloc("A",4),alloc("B",3),alloc("C",5),alloc("D",4),free("A"),free("C"),alloc("E",7),free("B"),alloc("E",7)],
  },
  "heap-capacity-fragmentation": {
    title: ["容量不足还是碎片太多","Capacity failure versus fragmentation"],
    task: ["对照两个失败请求。比较总量和最大块。","Compare two failing requests and inspect total free space versus the largest block."],
    result: ["碎片场景的空闲总量够用。","Fragmentation can block a request that fits the total free space."],
    commands: [alloc("A",4),alloc("B",4),alloc("C",4),alloc("D",4),free("B"),free("D"),alloc("E",9),alloc("E",6)],
  },
};

export function pagingPreset(id?: string): ReturnType<typeof pageReplacementEngine.preset> | undefined {
  const profile = pageCases[id as keyof typeof pageCases];
  return profile && { goalLabel: profile.title[0], frameCount: profile.frames, references: [...profile.pages] };
}

export function heapPreset(id?: string): Heap | undefined {
  const profile = heapCases[id as keyof typeof heapCases];
  return profile && { goalLabel: profile.title[0], heapSize: 16, commands: profile.commands };
}

export const systemReuseCases: NativeCase[] = [
  ...cpu.map(([id, lesson, title, english, task, taskEn, topic]): NativeCase => ({
    id, space: "systems", level: "进阶", runtime: "CPU Scheduler",
    path: "systems/index.html?lesson=" + lesson, title, english, description: task, englishDescription: taskEn,
    topicIds: [topic], steps: ["先记下甘特图。", task, "用对比图检查等待变化。"],
    stepsEn: ["Record the original Gantt chart.", taskEn, "Check the change in the metrics comparison."],
  })),
  ...Object.entries(pageCases).map(([id, profile]): NativeCase => ({
    id, space: "systems", level: "高级", runtime: "AlgoVerse · FIFO / LRU / OPT", view: "paging",
    title: profile.title[0], english: profile.title[1], description: profile.task[0], englishDescription: profile.task[1],
    topicIds: [id === "page-scan-pollution" || id === "page-phase-shift" ? "working-set-thrashing" : "page-replacement-lru"],
    steps: [profile.task[0], profile.result[0]],
    stepsEn: [profile.task[1], profile.result[1]],
  })),
  ...Object.entries(heapCases).map(([id, profile]): NativeCase => ({
    id, space: "systems", level: "高级", runtime: "AlgoVerse · First fit / Best fit", view: "resources",
    title: profile.title[0], english: profile.title[1], description: profile.task[0], englishDescription: profile.task[1],
    topicIds: ["heap-fit-fragmentation"], steps: [profile.task[0], profile.result[0]],
    stepsEn: [profile.task[1], profile.result[1]],
  })),
];
