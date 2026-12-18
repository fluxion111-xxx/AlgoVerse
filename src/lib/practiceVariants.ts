import { getDeepLesson } from "@/content/lessons/index";
import type { LessonExercise } from "@/content/lessons/types";
import { getKnowledgeTopic, knowledgeEntries } from "@/lib/knowledge";
import type { PracticeResult } from "@/lib/knowledgePractice";

export type PracticeAlternative =
  | {
      mode: "curriculum";
      key: string;
      sourceTopicId: string;
      exerciseId: string;
      kind: LessonExercise["kind"];
      level: LessonExercise["level"];
      prompt: string;
      options?: readonly string[];
      sourceLabel: string;
    }
  | {
      mode: "variant";
      key: string;
      sourceTopicId: string;
      kind: "single" | "integer";
      level: LessonExercise["level"];
      prompt: string;
      options?: readonly string[];
      answer: number;
      explanation: string;
      sourceLabel: string;
    };

function buildParameterizedVariants(topicId: string, courseTitle: string, topicTitle: string): PracticeAlternative[] {
  const hay = `${topicId} ${courseTitle} ${topicTitle}`.toLowerCase();
  const variants: PracticeAlternative[] = [];

  if (/sort|排序|quicksort|merge|算法|complexity|复杂|search|二分|binary/.test(hay)) {
    const n1 = 1024;
    const steps1 = Math.log2(n1);
    variants.push({
      mode: "variant",
      key: `var-bsearch-${n1}`,
      sourceTopicId: topicId,
      kind: "integer",
      level: "基础",
      prompt: `在包含 ${n1} 个升序元素的数组上执行二分查找，最坏情况下最多需要比较多少次（取 ⌈log₂(${n1})⌉ + 1 之前的折半次数 log₂(${n1})）？`,
      answer: steps1,
      explanation: `每次比较将查找区间缩小一半，log₂(${n1}) = ${steps1}，因此最多只需 ${steps1} 次折半即可定位边界。`,
      sourceLabel: "参数化变式",
    });
    variants.push({
      mode: "variant",
      key: "var-qsort-worst",
      sourceTopicId: topicId,
      kind: "single",
      level: "进阶",
      prompt: "对长度为 n 的严格升序数组使用“固定取最右元素为枢轴”的快速排序，其时间复杂度会退化为：",
      options: ["O(n)", "O(n log n)", "O(n²)", "O(log n)"],
      answer: 2,
      explanation: "固定枢轴在严格有序数组上每次只能将规模从 n 缩减为 n-1，递归深度退化为 n，总比较次数为 n(n-1)/2 = O(n²)。",
      sourceLabel: "参数化变式",
    });
  }

  if (/page|页|fifo|lru|memory|内存|os|操作系统|sched|调度|deadlock|死锁/.test(hay)) {
    variants.push({
      mode: "variant",
      key: "var-belady-frames",
      sourceTopicId: topicId,
      kind: "single",
      level: "进阶",
      prompt: "对页访问序列 1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5 使用 FIFO 页面置换算法，将物理页框数从 3 增加到 4 时，缺页次数的变化是：",
      options: ["从 9 次减少到 8 次", "从 9 次增加到 10 次（Belady 异常）", "保持 9 次不变", "从 10 次减少到 7 次"],
      answer: 1,
      explanation: "FIFO 不具备栈性质（inclusion property），在该经典序列上 3 页框缺页 9 次，4 页框反而缺页 10 次，即 Belady 异常。",
      sourceLabel: "参数化变式",
    });
    variants.push({
      mode: "variant",
      key: "var-lru-stack",
      sourceTopicId: topicId,
      kind: "single",
      level: "基础",
      prompt: "下列哪种页面置换策略满足“栈性质”，因此绝不会出现 Belady 异常？",
      options: ["FIFO（先进先出）", "随机置换", "LRU（最近最少使用）", "固定轮询"],
      answer: 2,
      explanation: "LRU 和 OPT 都满足栈性质：k 个页框时的驻留页集合总是 k+1 个页框时的子集，因此增加页框绝不会增加缺页次数。",
      sourceLabel: "参数化变式",
    });
  }

  if (/sql|db|database|数据库|index|索引|b\+|事务|acid|join|mvcc/.test(hay)) {
    variants.push({
      mode: "variant",
      key: "var-sql-index-expr",
      sourceTopicId: topicId,
      kind: "single",
      level: "进阶",
      prompt: "表 orders 的 bucket 列已建 B+ 树索引。下列哪条查询最容易导致优化器放弃 Index Scan 而退化为 Seq Scan？",
      options: [
        "SELECT * FROM orders WHERE bucket = 42;",
        "SELECT * FROM orders WHERE bucket + 0 = 42;",
        "SELECT id FROM orders WHERE bucket = 42 LIMIT 10;",
        "SELECT * FROM orders WHERE bucket BETWEEN 40 AND 42;",
      ],
      answer: 1,
      explanation: "对索引列施加算术或函数表达式（bucket + 0）后，查询条件不再直接匹配索引键值序，优化器通常只能全表扫描计算表达式。",
      sourceLabel: "参数化变式",
    });
  }

  if (/python|c\+\+|编程|程序|递归|栈|指针|scope|alias|变量|函数/.test(hay)) {
    variants.push({
      mode: "variant",
      key: "var-py-default-arg",
      sourceTopicId: topicId,
      kind: "single",
      level: "进阶",
      prompt: "Python 函数 def add(x, buf=[]): buf.append(x); return len(buf) 连续调用 add(1)、add(2)、add(3) 的返回值依次是：",
      options: ["1, 1, 1", "1, 2, 3", "0, 1, 2", "抛出 TypeError"],
      answer: 1,
      explanation: "Python 的默认参数表达式仅在函数定义时求值一次，三次调用共享同一个列表对象 buf，因此长度依次变为 1、2、3。",
      sourceLabel: "参数化变式",
    });
  }

  if (/network|网络|tcp|udp|ip|http|路由|拥塞|dns/.test(hay)) {
    variants.push({
      mode: "variant",
      key: "var-tcp-congestion",
      sourceTopicId: topicId,
      kind: "single",
      level: "进阶",
      prompt: "在 TCP 拥塞控制中，当发送端检测到超时丢包（Timeout）时，拥塞窗口 cwnd 与慢启动阈值 ssthresh 的典型变化是：",
      options: [
        "cwnd 翻倍，ssthresh 不变",
        "ssthresh 减半，cwnd 重置为 1 MSS 重新慢启动",
        "cwnd 与 ssthresh 均保持不变",
        "直接关闭连接",
      ],
      answer: 1,
      explanation: "超时通常意味着严重拥塞，TCP 将 ssthresh 设为当前 cwnd 的一半，并将 cwnd 降至 1 MSS 重新进入慢启动阶段。",
      sourceLabel: "参数化变式",
    });
  }

  if (variants.length === 0) {
    variants.push({
      mode: "variant",
      key: `var-general-verify-${topicId}`,
      sourceTopicId: topicId,
      kind: "single",
      level: "基础",
      prompt: `在验证「${topicTitle}」相关结论时，下列哪种实验设计最能避免“单一特例误判”？`,
      options: [
        "只运行一次默认参数并直接下结论",
        "固定其余变量，设计正常输入与边界/反例输入进行双轮快照对照",
        "同时改动全部参数且不记录原始配置",
        "仅凭直觉推导，不查看实测输出",
      ],
      answer: 1,
      explanation: "控制单一变量并构造边界/反例输入进行双轮对照，才能从实测数据中验证结论的成立条件与边界。",
      sourceLabel: "通用变式",
    });
  }

  return variants;
}

export function buildPracticeAlternatives(
  topicId: string,
  excludeExerciseId: string,
  preferredLevel?: LessonExercise["level"],
): PracticeAlternative[] {
  const current = getKnowledgeTopic(topicId);
  if (!current) return [];

  const pool: PracticeAlternative[] = [];
  const seenPrompts = new Set<string>();

  const pushCurriculum = (
    sourceTopicId: string,
    exerciseId: string,
    kind: LessonExercise["kind"],
    level: LessonExercise["level"],
    prompt: string,
    options: readonly string[] | undefined,
    sourceLabel: string,
  ) => {
    if (sourceTopicId === topicId && exerciseId === excludeExerciseId) return;
    if (seenPrompts.has(prompt)) return;
    seenPrompts.add(prompt);
    pool.push({
      mode: "curriculum",
      key: `${sourceTopicId}:${exerciseId}`,
      sourceTopicId,
      exerciseId,
      kind,
      level,
      prompt,
      options,
      sourceLabel,
    });
  };

  // 1. Same chapter topics first, then same course topics
  const sameChapter = knowledgeEntries.filter(
    (e) => e.course.id === current.course.id && e.chapter.id === current.chapter.id,
  );
  const sameCourse = knowledgeEntries.filter(
    (e) => e.course.id === current.course.id && e.chapter.id !== current.chapter.id,
  );

  for (const [group, label] of [
    [sameChapter, "同章换题"],
    [sameCourse, "同课程换题"],
  ] as const) {
    for (const entry of group) {
      const deep = getDeepLesson(entry.topic.id);
      if (deep) {
        for (const ex of deep.exercises) {
          pushCurriculum(
            entry.topic.id,
            ex.id,
            ex.kind,
            ex.level,
            ex.prompt,
            "options" in ex ? ex.options : undefined,
            entry.topic.id === topicId ? "同节换题" : `${label} · ${entry.topic.title}`,
          );
        }
      }
      const teachingExercises = entry.topic.teaching?.exercises ?? [];
      for (const ex of teachingExercises) {
        pushCurriculum(
          entry.topic.id,
          ex.id,
          "single",
          "基础",
          ex.prompt,
          ex.options,
          entry.topic.id === topicId ? "同节换题" : `${label} · ${entry.topic.title}`,
        );
      }
      if (pool.length >= 10) break;
    }
  }

  // Sort same-level matches earlier while preserving chapter priority
  if (preferredLevel) {
    pool.sort((a, b) => Number(b.level === preferredLevel) - Number(a.level === preferredLevel));
  }

  const variants = buildParameterizedVariants(topicId, current.course.title, current.topic.title);
  return [...pool.slice(0, 8), ...variants];
}

export function gradeVariantExercise(
  variant: Extract<PracticeAlternative, { mode: "variant" }>,
  rawChoice: FormDataEntryValue | null,
): PracticeResult | null {
  if (typeof rawChoice !== "string" || !rawChoice.trim()) return null;
  if (variant.kind === "integer") {
    const clean = rawChoice.normalize("NFKC").trim().replace(/^−/, "-");
    if (!/^[+-]?\d+$/.test(clean)) return null;
    return { correct: Number(clean) === variant.answer, explanation: variant.explanation };
  }
  if (!/^(0|[1-9][0-9]*)$/.test(rawChoice)) return null;
  const idx = Number(rawChoice);
  if (!variant.options || idx >= variant.options.length) return null;
  return { correct: idx === variant.answer, explanation: variant.explanation };
}
