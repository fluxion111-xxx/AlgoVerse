"use client";

import { useState } from "react";
import type { StudioProps } from "@/lib/labTasks/types";
import { useTaskObservation } from "@/lib/experiments/taskObservation";
import { parseCyk, parseCykInput } from "@/lib/studios/cyk";
import type { CykTree } from "@/lib/studios/vendor/openflap/cyk.cjs";
import { TrialSummary } from "./TrialSummary";

function Derivation({ node }: { node: CykTree }) {
  return (
    <li>
      <code>{node.symbol}</code>
      {node.children.length > 0 && (
        <ul>
          {node.children.map((child, i) => (
            <Derivation key={i} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function CykStudio({ task, initial, onResult, onSourceChange }: StudioProps) {
  const [input, setInput] = useState<{ grammar: string; input: string }>(() => {
    try {
      const { grammar, input } = parseCykInput(String(initial?.parameters.source ?? task.starter));
      return { grammar, input };
    } catch {
      const { grammar, input } = parseCykInput(task.starter);
      return { grammar, input };
    }
  });
  const [result, show] = useState<ReturnType<typeof parseCyk> | undefined>(() => {
    if (!initial) return undefined;
    try { return parseCyk(String(initial.parameters.source)); }
    catch { return undefined; }
  });
  const [selected, select] = useState<{ start: number; span: number }>();
  const [previous, compare] = useState<StudioProps["initial"]>();
  const [error, fail] = useState("");
  const source = JSON.stringify(input);
  const measured = result?.trial.parameters.input;
  const stale = !!result && result.trial.parameters.source !== source;
  useTaskObservation({
    source,
    parameters: input,
    status: error ? "error" : stale ? "edited" : result ? "completed" : "ready",
    error: error || undefined,
    trial: result?.trial ?? initial,
    frame: selected && {
      ...selected,
      variables: result?.table[selected.span - 1][selected.start],
    },
  });
  function edit(next: typeof input) {
    setInput(next);
    fail("");
    onSourceChange?.(JSON.stringify(next));
  }
  function run() {
    const snapshot = result?.trial ?? initial;
    try {
      const next = parseCyk(source);
      compare(snapshot);
      show(next);
      select(undefined);
      fail("");
    } catch (e) {
      compare(snapshot);
      show(undefined);
      select(undefined);
      fail((e as Error).message);
    }
  }
  return (
    <section className="guided-experiment cyk-lab">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run();
        }}
      >
        <label>
          乔姆斯基范式
          <textarea
            rows={8}
            maxLength={1400}
            spellCheck={false}
            value={input.grammar}
            onChange={(e) => edit({ ...input, grammar: e.target.value })}
          />
        </label>
        <label>
          输入串
          <input
            maxLength={24}
            value={input.input}
            onChange={(e) => edit({ ...input, input: e.target.value })}
          />
        </label>
        <button type="submit">计算 CYK 表</button>
        {error && <p role="alert">{error}</p>}
        <a href="/lab-runtime/licenses/opendsa.txt">OpenDSA · OpenFLAP · MIT</a>
      </form>
      <div>
        <h2>子串推导表</h2>
        {stale && <p role="status">输入已改，显示上轮结果。</p>}
        {result && (
          <>
            <p>
              <strong>{result.accepted ? "接受输入" : "拒绝输入"}</strong>{" "}
              <code>{String(measured) || "λ"}</code>
            </p>
            {result.table.length > 0 && (
              <div className="lab-table-scroll">
                <table aria-label="CYK 子串表">
                  <tbody>
                    {result.table.map((row, span) => (
                      <tr key={span}>
                        <th scope="row">{span + 1}</th>
                        {row.map((variables, start) => (
                          <td key={start}>
                            <button
                              type="button"
                              aria-pressed={
                                selected?.start === start &&
                                selected.span === span + 1
                              }
                              onClick={() => select({ start, span: span + 1 })}
                            >
                              {variables.join(", ") || "∅"}
                            </button>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {selected && (
              <p data-cyk-selection>
                <code>
                  {String(measured).slice(
                    selected.start,
                    selected.start + selected.span,
                  )}
                </code>
                {" → "}
                {result.table[selected.span - 1][selected.start].join(", ") ||
                  "∅"}
              </p>
            )}
            {result.tree && (
              <details>
                <summary>展开推导树</summary>
                <ul>
                  <Derivation node={result.tree} />
                </ul>
              </details>
            )}
            <TrialSummary
              key={JSON.stringify(result.trial)}
              trial={result.trial}
              previous={previous}
              onResult={stale ? undefined : onResult}
            />
          </>
        )}
      </div>
    </section>
  );
}
