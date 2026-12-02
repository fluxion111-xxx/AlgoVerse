"use client";

import { useEffect, useRef, useState } from "react";
import { parseXorInput, trainXor, type XorInput } from "@/lib/studios/xor";
import { useTaskObservation } from "@/lib/experiments/taskObservation";
import type { StudioProps } from "@/lib/labTasks/types";
import { TrialSummary } from "./TrialSummary";

export function XorStudio({ task, initial, onResult, onSourceChange }: StudioProps) {
  const [input, setInput] = useState<XorInput>(() => {
    try { return parseXorInput(String(initial?.parameters.source ?? task.starter)); }
    catch { return parseXorInput(task.starter); }
  });
  const [result, setResult] = useState<ReturnType<typeof trainXor> | undefined>(() => {
    if (!initial) return undefined;
    try { return trainXor(String(initial.parameters.source)); }
    catch { return undefined; }
  });
  const [previous, setPrevious] = useState<StudioProps["initial"]>();
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = JSON.stringify(input);
  const stale = !!result && result.trial.parameters.source !== source;
  useTaskObservation({
    source,
    parameters: input,
    status: error ? "error" : stale ? "edited" : result ? "completed" : "ready",
    error: error || undefined,
    trial: result?.trial ?? initial,
  });
  useEffect(() => {
    if (!canvas.current || !result) return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const size = canvas.current.width;
    const block = size / result.gridSize;
    for (const [index, value] of result.grid.entries()) {
      const shade = Math.round(130 + Math.max(-1, Math.min(1, value)) * 94);
      ctx.fillStyle = "rgb(" + shade + " " + shade + " " + shade + ")";
      ctx.fillRect(
        Math.floor((index % result.gridSize) * block),
        Math.floor(Math.floor(index / result.gridSize) * block),
        Math.ceil(block),
        Math.ceil(block),
      );
    }
    for (const { x, y, target } of result.test) {
      ctx.beginPath();
      ctx.arc(((x + 1) / 2) * size, ((1 - y) / 2) * size, 4.5, 0, 2 * Math.PI);
      ctx.fillStyle = target > 0 ? "#fff" : "#111";
      ctx.strokeStyle = target > 0 ? "#111" : "#fff";
      ctx.fill();
      ctx.stroke();
    }
  }, [result]);
  function edit(next: XorInput) {
    setInput(next);
    setError("");
    onSourceChange?.(JSON.stringify(next));
  }
  function run() {
    try {
      const next = trainXor(source);
      setPrevious(result?.trial ?? initial);
      setResult(next);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="guided-experiment">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run();
        }}
      >
        <label>
          隐藏层激活
          <select
            value={input.activation}
            onChange={(e) => edit({ ...input, activation: e.target.value === "tanh" ? "tanh" : "linear" })}
          >
            <option value="linear">线性</option>
            <option value="tanh">Tanh</option>
          </select>
        </label>
        <label>
          隐藏神经元
          <input
            type="number"
            min={2}
            max={8}
            value={Number.isFinite(input.width) ? input.width : ""}
            required
            onChange={(e) =>
              edit({ ...input, width: e.target.valueAsNumber })
            }
          />
        </label>
        <label>
          训练轮数
          <input
            type="number"
            min={1}
            max={240}
            value={Number.isFinite(input.epochs) ? input.epochs : ""}
            required
            onChange={(e) =>
              edit({ ...input, epochs: e.target.valueAsNumber })
            }
          />
        </label>
        <label>
          学习率
          <input
            type="number"
            min={0.005}
            max={0.25}
            step="any"
            required
            value={Number.isFinite(input.rate) ? input.rate : ""}
            onChange={(e) =>
              edit({ ...input, rate: e.target.valueAsNumber })
            }
          />
        </label>
        <button type="submit">开始训练</button>
        {error && <p role="alert">{error}</p>}
        <a href="/lab-runtime/licenses/tensorflow-playground.txt">
          TensorFlow Playground · Apache-2.0
        </a>
      </form>
      <div>
        <h2>分类决策面</h2>
        <p>圆点标记留出样本。</p>
        {stale && <p role="status">参数已改，显示上轮结果。</p>}
        {result && (
          <canvas
            ref={canvas}
            width={320}
            height={320}
            aria-label="异或分类决策面"
          />
        )}
        {result && (
          <>
            <TrialSummary
              trial={result.trial}
              previous={previous}
              onResult={stale ? undefined : onResult}
            />
            <details>
              <summary>查看训练轨迹</summary>
              <div className="lab-table-scroll">
                <table>
                  <thead>
                    <tr>
                      {result.trial.columns.map((label, i) => (
                        <th key={label}>
                          {["轮数", "训练损失", "留出损失"][i]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.trial.steps.map(([epoch, train, test]) => (
                      <tr key={epoch}>
                        <th scope="row">{epoch}</th>
                        <td>{train}</td>
                        <td>{test}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </div>
    </section>
  );
}
