"use client";
import { useTaskObservation } from "@/lib/experiments/taskObservation";
import { useRef, useState } from "react";
import { parseSyntax, syntaxTrial } from "@/lib/studios/syntax";
import type { StudioProps } from "@/lib/labTasks/types";
import { TrialNotebook } from "./TrialNotebook";
export function CompilerStudio({ task, initial, onResult, onSourceChange }: StudioProps) {
  const [source, setSource] = useState(String(initial?.parameters.source ?? task.starter));
  const [parsed, setParsed] = useState<ReturnType<typeof parseSyntax>>();
  const [err, setErr] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  function run() {
    try {
      setParsed(parseSyntax(source));
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
      setParsed(undefined);
    }
  }
  function locate(start: number, end: number) {
    editor.current?.focus();
    editor.current?.setSelectionRange(start, end);
  }
  const trial = parsed && syntaxTrial(source, parsed);
  useTaskObservation({source,status:err?"error":parsed?"parsed":"ready",error:err||undefined,trial,frame:parsed&&{tokens:parsed.tokens.slice(0,8),nodes:parsed.nodes.slice(0,8)}});
  return (
    <section className="studio">
      <div className="studio-split">
        <div>
          <label className="studio-label">
            JavaScript 源码
            <textarea
              ref={editor}
              value={source}
              maxLength={2048}
              rows={9}
              spellCheck={false}
              onChange={(e) => {
                setSource(e.target.value);
                setParsed(undefined);
                onSourceChange?.(e.target.value);
              }}
            />
          </label>
          <button onClick={run}>解析源码</button>
          {err && <p role="alert">{err}</p>}
          {parsed && (
            <>
              <h3>词元边界</h3>
              <div className="token-strip">
                {parsed.tokens.map((t) => (
                  <button
                    key={t.start}
                    title={t.kind + " [" + t.start + ", " + t.end + ")"}
                    onClick={() => locate(t.start, t.end)}
                  >
                    {t.text}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div>
          <h3>抽象语法树</h3>
          {parsed ? (
            <ol className="syntax-tree">
              {parsed.nodes.map((n, i) => (
                <li key={i} style={{ paddingInlineStart: Math.min(n.depth, 16) * 12 }}>
                  <button onClick={() => locate(n.start, n.end)}>
                    {n.kind} {n.operator}{" "}
                    <small>
                      [{n.start}, {n.end})
                    </small>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p>运行后，点节点查源码。</p>
          )}
        </div>
      </div>
      <TrialNotebook trial={trial} initial={initial} onResult={onResult} />
    </section>
  );
}
