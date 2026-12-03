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
