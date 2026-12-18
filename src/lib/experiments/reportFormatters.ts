const HIDDEN_REPORT_KEYS = new Set(["revision", "runId", "controls"]);

const FIELD_LABELS: Record<string, string> = {
  algorithm: "置换策略",
  processes: "实验参数（页框与序列）",
  playback: "回放进度",
  lastRun: "各策略实测结果",
  state: "执行状态",
  status: "运行状态",
  draft: "SQL 语句",
  lastSql: "最近执行 SQL",
  inTransaction: "事务状态",
  columns: "结果列",
  rows: "返回结果预览",
  returnedRows: "返回行数",
  affectedRows: "影响行数",
  error: "错误信息",
  language: "编程语言",
  engine: "运行环境",
  source: "源代码",
  lastOutput: "标准输出",
  diagnostics: "编译 / 诊断信息",
  step: "单步进度",
  line: "当前行号",
  frames: "调用栈与变量",
  lesson: "关联课例",
};

const STATE_LABELS: Record<string, string> = {
  ready: "就绪",
  running: "运行中",
  completed: "已完成",
  ok: "正常完成",
  error: "执行出错",
  failed: "失败",
  true: "进行中",
  false: "未开启",
};

export function isReportDisplayField(key: string): boolean {
  return !key.startsWith("__") && !HIDDEN_REPORT_KEYS.has(key);
}

export function formatFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  if (key.startsWith("参数·")) return `参数 · ${key.slice(3)}`;
  if (key.startsWith("实测·")) return `指标 · ${key.slice(3)}`;
  return key;
}

export type FormattedField = {
  rawKey: string;
  label: string;
  text: string;
  lines?: string[];
  code?: boolean;
};

function formatPagingRun(arr: unknown[]): string[] | null {
  if (!arr.length || typeof arr[0] !== "object" || arr[0] === null || !("policy" in arr[0])) return null;
  return arr.map((item) => {
    const r = item as { policy?: string; hits?: number; faults?: number; frames?: unknown[]; evicted?: unknown };
    const frames = Array.isArray(r.frames) ? `[${r.frames.join(", ")}]` : "—";
    const evicted = r.evicted !== null && r.evicted !== undefined ? `，最近淘汰页 ${r.evicted}` : "";
    return `${r.policy ?? "策略"}：命中 ${r.hits ?? 0} 次 · 缺页 ${r.faults ?? 0} 次 · 页框 ${frames}${evicted}`;
  });
}

function formatCallFrames(arr: unknown[]): string[] | null {
  if (!arr.length || typeof arr[0] !== "object" || arr[0] === null || !("name" in arr[0])) return null;
  return arr.map((item) => {
    const f = item as { name?: string; line?: number; variables?: { name?: string; value?: string }[] };
    const vars = Array.isArray(f.variables) && f.variables.length
      ? f.variables.map((v) => `${v.name}=${v.value}`).join("，")
      : "无局部变量";
    return `${f.name ?? "frame"}()（第 ${f.line ?? "-"} 行）：${vars}`;
  });
}

function formatGenericJson(parsed: unknown): { text: string; lines?: string[] } {
  if (Array.isArray(parsed)) {
    const paging = formatPagingRun(parsed);
    if (paging) return { text: paging.join("；"), lines: paging };
    const frames = formatCallFrames(parsed);
    if (frames) return { text: frames.join("；"), lines: frames };
    if (parsed.every((v) => typeof v !== "object" || v === null)) {
      return { text: parsed.map(String).join(", ") };
    }
    if (parsed.every((v) => Array.isArray(v))) {
      const preview = (parsed as unknown[][]).slice(0, 5).map((row) => row.map((c) => (c === null ? "NULL" : String(c))).join(" | "));
      if (parsed.length > 5) preview.push(`… 共 ${parsed.length} 行`);
      return { text: preview.join("；"), lines: preview };
    }
    const items = parsed.slice(0, 6).map((item) =>
      typeof item === "object" && item !== null
        ? Object.entries(item as Record<string, unknown>)
            .slice(0, 5)
            .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
            .join("，")
        : String(item),
    );
    return { text: items.join("；"), lines: items };
  }
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.references) && typeof obj.frameCount === "number") {
      const lines = [
        `物理页框数：${obj.frameCount}`,
        `页访问序列（共 ${obj.references.length} 步）：${obj.references.join(", ")}`,
      ];
      return { text: lines.join("；"), lines };
    }
    const pairs = Object.entries(obj).map(([k, v]) => {
      const val = Array.isArray(v)
        ? v.every((x) => typeof x !== "object") ? v.join(", ") : `${v.length} 项`
        : typeof v === "object" && v !== null
          ? JSON.stringify(v)
          : String(v);
      return `${k}：${val}`;
    });
    return { text: pairs.join("；"), lines: pairs.length > 2 ? pairs : undefined };
  }
  return { text: String(parsed) };
}

export function formatSnapshotField(key: string, rawValue: string): FormattedField {
  const label = formatFieldLabel(key);
  const trimmed = (rawValue ?? "").trim();

  if (key === "draft" || key === "lastSql" || key === "source") {
    return { rawKey: key, label, text: trimmed || "—", code: true };
  }
  if (key === "state" || key === "status" || key === "inTransaction") {
    return { rawKey: key, label, text: STATE_LABELS[trimmed] ?? trimmed };
  }
  if (key === "playback" && /^\d+\/\d+$/.test(trimmed)) {
    const [cur, total] = trimmed.split("/");
    return { rawKey: key, label, text: `第 ${cur} / ${total} 步` };
  }
  if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    try {
      const parsed = JSON.parse(trimmed);
      const formatted = formatGenericJson(parsed);
      return { rawKey: key, label, ...formatted };
    } catch {
      // Keep original text if not valid JSON.
    }
  }
  return { rawKey: key, label, text: trimmed || "—" };
}

export function formatSnapshotFieldsForDisplay(fields: Record<string, string>): FormattedField[] {
  return Object.entries(fields)
    .filter(([k]) => isReportDisplayField(k))
    .map(([k, v]) => formatSnapshotField(k, v));
}

export function formatDiffValue(key: string, rawValue: string): string {
  if (rawValue === "—") return "—";
  return formatSnapshotField(key, rawValue).text;
}
