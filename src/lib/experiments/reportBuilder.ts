import type { ExperimentReport, ExperimentSnapshot } from "./snapshotTypes";
import {
  formatDiffValue,
  formatFieldLabel,
  formatSnapshotFieldsForDisplay,
  isReportDisplayField,
} from "./reportFormatters";

function escapeCell(value: string) {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").slice(0, 180);
}

export function buildComparisonRows(a: ExperimentSnapshot, b: ExperimentSnapshot) {
  const keys = Array.from(new Set([...Object.keys(a.fields), ...Object.keys(b.fields)])).filter(isReportDisplayField);
  return keys.map((key) => {
    const rawLeft = a.fields[key] ?? "—";
    const rawRight = b.fields[key] ?? "—";
    return {
      key,
      label: formatFieldLabel(key),
      left: formatDiffValue(key, rawLeft),
      right: formatDiffValue(key, rawRight),
      changed: rawLeft !== rawRight,
    };
  });
}

export function renderReportMarkdown(report: Omit<ExperimentReport, "markdown">): string {
  const lines: string[] = [
    `# ${report.title}`,
    "",
    `> 生成时间：${new Date(report.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}  `,
    `> 生成方式：${report.mode === "ai" ? `阿洛 AI 实测证据分析（${report.model ?? "LibreChat"}）` : "实测数据标准模板"}  `,
    `> 实验快照数：${report.snapshots.length} 组`,
    "",
    "## 一、实验目的",
    report.purpose,
    "",
    "## 二、运行环境与参数快照",
  ];

  report.snapshots.forEach((snap, idx) => {
    lines.push(`### 快照 ${idx + 1}：${snap.title}`);
    lines.push(`- **所属模块**：\`${snap.space}\`${snap.task ? ` / \`${snap.task}\`` : ""}`);
    lines.push(`- **运行环境**：${snap.environment.runtime}`);
    lines.push(`- **采集时间**：${new Date(snap.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}`);
    if (snap.summary) lines.push(`- **状态摘要**：${snap.summary}`);
    lines.push(`- **复现入口**：\`${snap.restoreHref}\``);
    const entries = formatSnapshotFieldsForDisplay(snap.fields);
    if (entries.length > 0) {
      lines.push("", "| 参数 / 观测项 | 实测结果 |", "|---|---|");
      for (const item of entries) {
        lines.push(`| ${escapeCell(item.label)} | ${escapeCell(item.text)} |`);
      }
    }
    lines.push("");
  });

  if (report.snapshots.length >= 2) {
    const rows = buildComparisonRows(report.snapshots[0], report.snapshots[1]);
    const changed = rows.filter((r) => r.changed);
    lines.push("## 三、双轮参数与指标差异对照", "");
    lines.push(`| 对比项 | 快照 1（${escapeCell(report.snapshots[0].title)}） | 快照 2（${escapeCell(report.snapshots[1].title)}） | 变化 |`);
    lines.push("|---|---|---|---|");
    for (const row of (changed.length ? changed : rows).slice(0, 24)) {
      lines.push(`| ${escapeCell(row.label)} | ${escapeCell(row.left)} | ${escapeCell(row.right)} | ${row.changed ? "已变化" : "一致"} |`);
    }
    lines.push("");
  }

  lines.push("## 四、现象分析与诊断", report.analysis, "");
  lines.push("## 五、实验结论", report.conclusion, "");

  if (report.followUpQuestions.length > 0) {
    lines.push("## 六、延伸思考与后续验证");
    report.followUpQuestions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
    lines.push("");
  }

  return lines.join("\n");
}

export function buildDeterministicReport(
  id: string,
  title: string,
  snapshots: ExperimentSnapshot[],
): ExperimentReport {
  const primary = snapshots[0];
  const isCompare = snapshots.length >= 2;
  const changedCount = isCompare
    ? buildComparisonRows(snapshots[0], snapshots[1]).filter((r) => r.changed).length
    : 0;

  const displayCount = primary ? formatSnapshotFieldsForDisplay(primary.fields).length : 0;

  const purpose = primary
    ? isCompare
      ? `对比「${primary.title}」与「${snapshots[1].title}」两组实验快照，观察参数调整对实测结果的影响。`
      : `记录「${primary.title}」（${primary.environment.runtime}）的当前参数与运行指标，作为后续对照与复现基线。`
    : "记录实验运行参数与观测结果。";

  const analysis = isCompare
    ? `本次对照了 ${snapshots.length} 组实验快照，共有 ${changedCount} 项参数或指标发生变化。具体差异见上方对照表，可通过复现链接回到原工作台继续调整变量。`
    : `本次快照记录了 ${displayCount} 项有效参数与观测结果。${primary?.summary ? `${primary.summary}` : "建议调整一组控制变量后再次保存快照，与当前结果进行对照。"}`;

  const conclusion = isCompare
    ? "两组快照的实测差异清晰反映了关键参数对算法或系统行为的影响，可结合对应章节进一步核对原理。"
    : "当前实验参数与运行结果已完整保存，后续可一键恢复至该状态继续验证。";

  const followUpQuestions = [
    "如果将当前实验中的核心规模或边界条件扩大一倍，关键指标会呈线性还是非线性变化？",
    "尝试构造一组极端/退化输入保存为第二份快照，观察系统是否出现反直觉现象。",
  ];

  const base: Omit<ExperimentReport, "markdown"> = {
    id,
    createdAt: new Date().toISOString(),
    title,
    mode: "deterministic",
    snapshots,
    purpose,
    analysis,
    conclusion,
    followUpQuestions,
  };

  return { ...base, markdown: renderReportMarkdown(base) };
}
