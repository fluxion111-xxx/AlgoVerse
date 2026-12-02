"use client";
import { roomCopy } from "./roomCopy";
import { saveBrowserTrial } from "../../actions";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import Link from "next/link";
import englishErrors from "@/components/experiments/vendor/pglite-repl/errors.en.json";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { ClassroomDatabase } from "@/components/experiments/vendor/pglite-repl/Repl.js";
const Repl = dynamic(
  () =>
    import("@/components/experiments/vendor/pglite-repl/Repl.js").then(
      (m) => m.Repl,
    ),
  { ssr: false },
);
export function DatabaseTerminal({
  language,
  observationRef,
}: {
  language: "zh" | "en";
  observationRef: React.RefObject<Record<string, string>>;
}) {
  const copy = roomCopy[language];
  const en = language === "en";
  const message = (s: string) =>
    en ? ((englishErrors as Record<string, string>)[s] ?? s) : s;
  const [epoch, reset] = useState(0);
  const [database, setDatabase] = useState<ClassroomDatabase>();
  const [observation, observe] = useState<{
    id: string;
    trial: RuntimeTrial;
  }>();
  const [record, setRecord] = useState<{
    observationId: string;
    runId: string;
  }>();
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    observationRef.current = { state: "starting" };
    setDatabase(undefined);
    setSaveError("");
    setError("");
    observe(undefined);
    setRecord(undefined);
    const worker = new Worker("/lab-runtime/repl-worker.mjs", {
      type: "module",
    });
    const requests = new Map<
      number,
      {
        sql: string;
        kind: string;
        resolve: (v: unknown) => void;
        reject: (e: Error) => void;
        timer: ReturnType<typeof setTimeout>;
      }
    >();
    let id = 0,
      closed = false;
    function close(reason: string) {
      closed = true;
      worker.terminate();
      for (const item of requests.values()) {
        clearTimeout(item.timer);
        item.reject(Error(reason));
      }
      requests.clear();
    }
    function request(kind: string, sql: string) {
      if (closed) return Promise.reject(Error("数据库已关闭"));
      return new Promise((resolve, reject) => {
        const key = ++id;
        const timer = setTimeout(
          () => {
            observationRef.current = {
              state: "timeout",
              lastSql: sql.slice(0, 2048),
              error: "execution timeout",
            };
            close("执行超时");
            setError("执行超时，请重开会话。");
          },
          kind === "init" ? 30000 : 5000,
        );
        requests.set(key, { resolve, reject, timer, sql, kind });
        worker.postMessage({ key, kind, sql });
      });
    }
    worker.onmessage = ({ data }) => {
      if (data.trial) {
        observe({ id: crypto.randomUUID(), trial: data.trial });
        setRecord(undefined);
      }
      const req = requests.get(data.key);
      if (!req) return;
      if (req.kind === "init")
        observationRef.current = { state: data.error ? "failed" : "ready" };
      if (req.kind === "exec") {
        const result = data.value?.[0];
        observationRef.current = {
          state: data.error ? "error" : "completed",
          lastSql: req.sql.slice(0, 2048),
          ...(data.error
            ? { error: String(data.error).slice(0, 500) }
            : {
                columns: JSON.stringify(
                  result?.fields?.map((f: { name: string }) => f.name) ?? [],
                ).slice(0, 800),
                rows: JSON.stringify(result?.rows?.slice(0, 12) ?? []).slice(
                  0,
                  2500,
                ),
                returnedRows: String(result?.rows?.length ?? 0),
              }),
        };
      }
      clearTimeout(req.timer);
      requests.delete(data.key);
      if (data.error) req.reject(Error(data.error));
      else req.resolve(data.value);
    };
    worker.onerror = () => {
      observationRef.current = {
        state: "failed",
        error: "PostgreSQL worker failed",
      };
      close("数据库加载失败");
      setError("数据库加载失败");
    };
    request("init", "")
      .then(() => {
        if (!closed)
          setDatabase({
            waitReady: Promise.resolve(),
            classroomMetaCommands: true,
            exec: (sql: string) => request("exec", sql),
            query: (sql: string) => request("schema", sql),
          });
      })
      .catch((e) => {
        if (!closed) setError(e.message);
      });
    return () => close("会话结束");
  }, [epoch, observationRef]);
  async function save() {
    if (!observation || saving) return;
    setSaveError("");
    setSaving(true);
    try {
      const runId = await saveBrowserTrial(
        observation.id,
        "postgres-query-plan",
        "query-plans",
        observation.trial,
      );
      setRecord({ observationId: observation.id, runId });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="classroom-repl">
      <header>
        <p>
          {copy.courseTables}
          <code>orders</code>
          {copy.tableJoin}
          <code>customers</code>
          {copy.sqlHint}
        </p>
        <button
          onClick={() => {
            setDatabase(undefined);
            reset((n) => n + 1);
          }}
        >
          {copy.restartSession}
        </button>
      </header>
      {observation &&
        (record?.observationId === observation.id ? (
          <Link href={"/experiments/runs/" + record.runId}>
            {copy.viewRecordAndDiagnosis}
          </Link>
        ) : (
          <button disabled={saving} onClick={save}>
            {copy.saveLatestQueryPlan}
          </button>
        ))}
      {saveError && <p role="alert">{message(saveError)}</p>}
      {error ? (
        <p role="alert">{message(error)}</p>
      ) : database ? (
        <Repl
          language={language}
          key={epoch}
          pg={database}
          theme="dark"
          showTime
        />
      ) : (
        <p>{copy.startingPostgreSQL}</p>
      )}
    </section>
  );
}
