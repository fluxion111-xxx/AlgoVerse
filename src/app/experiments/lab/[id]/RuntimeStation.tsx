"use client";
import { useRef, useState, type ComponentProps, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { saveBrowserTrial } from "../../actions";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import type { StudioTask, StudioProps } from "@/lib/labTasks/types";
import { LabAssistant } from "@/components/experiments/LabAssistant";
import { canDraftStudioTask, type StudioDraft } from "@/lib/labDraft";
import { canExecuteStudioDraft } from "@/lib/experiments/studioExecution";
import { parseNetlist } from "@/lib/labTasks/netlist";
const XorStudio = dynamic(() => import("@/components/experiments/studios/XorStudio").then(m=>m.XorStudio),{ssr:false});
const CykStudio = dynamic(() => import("@/components/experiments/studios/CykStudio").then(m=>m.CykStudio),{ssr:false});
const studios: Record<string, ComponentType<StudioProps>> = {
  database: dynamic(() => import("@/components/experiments/studios/SqlStudio").then((m) => m.SqlStudio), {
    ssr: false,
  }),
  circuits: dynamic(
    () => import("@/components/experiments/studios/CircuitStudio").then((m) => m.CircuitStudio),
    { ssr: false },
  ),
  programming: dynamic(() => import("@/components/experiments/studios/CodeStudio").then((m) => m.CodeStudio), {
    ssr: false,
  }),
  learning: dynamic(
    () => import("@/components/experiments/studios/TrainingStudio").then((m) => m.TrainingStudio),
    { ssr: false },
  ),
  graphics: dynamic(
    () => import("@/components/experiments/studios/GraphicsStudio").then((m) => m.GraphicsStudio),
    { ssr: false },
  ),
  compiler: dynamic(
    () => import("@/components/experiments/studios/CompilerStudio").then((m) => m.CompilerStudio),
    { ssr: false },
  ),
  git: dynamic(() => import("@/components/experiments/studios/GitStudio").then((m) => m.GitStudio), {
    ssr: false,
  }),
  events: dynamic(() => import("@/components/experiments/studios/EventStudio").then((m) => m.EventStudio), {
    ssr: false,
  }),
};
export function RuntimeStation({
  task,
  topic,
  initial,
  assistant,
}: {
  task: StudioTask;
  topic?: string;
  initial?: RuntimeTrial;
  assistant: ComponentProps<typeof LabAssistant>;
}) {
  const router = useRouter(),
    pending = useRef<{ input: string; key: string } | null>(null);
  const draftRun = useRef<{ input: string; id: string } | null>(null);
  const [source, setSource] = useState(String(initial?.parameters.source ?? task.starter)),
    [applied, setApplied] = useState<{ source: string; revision: number }>();
  const [controls,setControls]=useState<Parameters<NonNullable<StudioProps["onControlsChange"]>>[0]>({});
  async function save(trial: RuntimeTrial) {
    const input = JSON.stringify(trial);
    if (pending.current?.input !== input) pending.current = { input, key: crypto.randomUUID() };
    const run = await saveBrowserTrial(pending.current.key, task.id, topic, trial);
    pending.current = null;
    router.push("/experiments/runs/" + run);
  }
  async function executeDraft(draft: StudioDraft, signal: AbortSignal) {
    let bits = controls.bits;
    if (task.space === "circuits" && bits) {
      const previousInputs = parseNetlist(source).nodes.filter(node => node.type === "Input");
      const settings = new Map(previousInputs.map(({ id }, index) => [id, bits?.[index]]));
      const nextInputs = parseNetlist(draft.source).nodes.filter(node => node.type === "Input");
      if (nextInputs.some(({ id }) => !settings.get(id))) throw new Error("请先载入草稿，再核对输入开关。");
      bits = nextInputs.map(({ id }) => settings.get(id)).join("");
    }
    const payload = { ...draft, topicId: topic, controls: { bits }, hypothesis: controls.hypothesis?.trim() || undefined };
    const input = JSON.stringify(payload);
    if (draftRun.current?.input !== input) draftRun.current = { input, id: crypto.randomUUID() };
    const response = await fetch("/api/experiments/execute-draft", {
      method: "POST", signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, confirmed: true, runId: draftRun.current.id }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message ?? "运行失败，请重试。");
    router.push("/experiments/runs/" + encodeURIComponent(result.runId));
  }
  const Studio = task.id==="train-xor-activation" ? XorStudio : task.id==="syntax-cyk-membership" ? CykStudio : studios[task.space];
  const notices: Record<string, string[]> = {
    graphics: ["three"],
    compiler: ["acorn"],
    git: ["isomorphic-git", "memfs"],
  };
  return (
    <>
      <details className="lab-guide" open>
        <summary>引导实验</summary>
        <p>{task.goal}</p>
        <ol>
          {task.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p>自由探索 · {task.challenge}</p>
      </details>
      <Studio
        key={applied?.revision ?? 0}
        task={applied ? { ...task, starter: applied.source } : task}
        initial={applied ? undefined : initial}
        onResult={save}
        onSourceChange={setSource}
        onControlsChange={setControls}
      />
      {notices[task.space]?.map((lib) => (
        <a className="runtime-license" key={lib} href={"/lab-runtime/licenses/" + lib + ".txt"}>
          {lib} 许可证 ↗　
        </a>
      ))}
      {canDraftStudioTask(task) && <details className="lab-analysis" id="run-diagnosis">
        <summary>AI 草拟输入</summary>
        <LabAssistant
          {...assistant}
          liveSource={source}
          controls={controls}
          draft={{ experimentId: task.id, source }}
          onRunDraft={canExecuteStudioDraft(task.space) ? executeDraft : undefined}
          onApply={(d) => {
            if (d.experimentId === task.id) {
              setSource(d.source);
              setApplied((p) => ({ source: d.source, revision: (p?.revision ?? 0) + 1 }));
            }
          }}
        />
      </details>}
    </>
  );
}
