import { visibleSnapshotFields, type ExperimentReport, type ExperimentSnapshot } from "./snapshotTypes";

function escapeCell(value: string) {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").slice(0, 180);
}

export function buildComparisonRows(a: ExperimentSnapshot, b: ExperimentSnapshot) {
  const keys = Array.from(new Set([...Object.keys(a.fields), ...Object.keys(b.fields)])).filter((k) => !k.startsWith("__"));
  return keys.map((key) => {
    const left = a.fields[key] ?? "—";
    const right = b.fields[key] ?? "—";
    return { key, left, right, changed: left !== right };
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
    const entries = visibleSnapshotFields(snap.fields);
    if (entries.length > 0) {
      lines.push("", "| 参数 / 观测项 | 实测值 |", "|---|---|");
      for (const [k, v] of entries) {
        lines.push(`| ${escapeCell(k)} | ${escapeCell(v)} |`);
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
      lines.push(`| ${escapeCell(row.key)} | ${escapeCell(row.left)} | ${escapeCell(row.right)} | ${row.changed ? "已变化" : "一致"} |`);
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

  const purpose = primary
    ? `围绕「${primary.title}」（模块：${primary.space}）记录真实运行参数与观测指标，${
        isCompare ? `并对 ${snapshots.length} 组实验快照进行对照验证，分析参数变化对系统行为的影响。` : "沉淀可复现的实验基线状态以便后续对比与诊断。"
      }`
    : "记录并总结实验运行过程与实测观测结果。";

  const analysis = isCompare
    ? `本次共对比 ${snapshots.length} 组真实实验快照，其中共有 ${changedCount} 项参数或观测指标发生变化。所有对比数据均直接采自实验室运行态，可在上方对照表中逐项核验关键指标差异，并点击复现链接回到原环境继续调整参数。`
    : `本次快照完整采集了实验在「${primary?.environment.runtime ?? "实验室环境"}」下的 ${
        visibleSnapshotFields(primary?.fields ?? {}).length
      } 项参数与观测字段。${primary?.summary ? `核心状态摘要：${primary.summary}` : "建议调整一组关键控制变量后再次保存快照，进行双轮对照分析。"}`;

  const conclusion = isCompare
    ? "通过对照两组真实实验快照的参数与实测输出，明确了关键变量对算法/系统指标的实际影响。建议将当前实验快照与知识中心对应知识点结合复习。"
    : "已完成当前实验态的完整保存与基线记录，后续可通过复现链接一键还原参数并继续开展多轮对比实验。";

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
