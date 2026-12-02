"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveBrowserTrial } from "../../actions";
import type { RuntimeTrial } from "@/lib/runtimeTrial";
import type { DatabaseCommand } from "@/lib/experiments/liveRoom";
import { beginnerExplain, beginnerPlanSql, beginnerSelect, isBeginnerSelect, readBeginnerPlan, type DatabaseGuideTools, type GuidePlan } from "@/lib/experiments/onboarding";
import type { ClassroomDatabase, ReplProps } from "@/components/experiments/vendor/pglite-repl/Repl.js";
import { WorkbenchIcon } from "@/components/experiments/WorkbenchIcon";
import { databaseName } from "../../../../../public/lab-runtime/database-operations.mjs";
import { CreateTable, DatabaseExplorer, type DatabaseRequest, type TableName, type TablePage } from "./DatabaseExplorer";
import { databaseCopy } from "./databaseCopy";
import { roomCopy } from "./roomCopy";
import "./database-workbench.css";

const Repl = dynamic(() => import("@/components/experiments/vendor/pglite-repl/Repl.js").then((module) => module.Repl), { ssr: false });
type LocalDatabase = { id: string; name: string };
type Session = { request: DatabaseRequest; repl: ClassroomDatabase; assistantExec: (sql: string) => Promise<unknown> };
type Plan = { key: string; plan: string; sql: string };
const tabs = ["query", "data", "schema", "indexes", "plan"] as const;
const initialDatabase = "sample";
const queryKinds = new Set(["exec", "assistant", "seed", "change"]);
function serializedControls(rows: unknown[]) {
  const result = [];
  for (const row of rows) {
    if (JSON.stringify([...result, row]).length > 2500) break;
    result.push(row);
  }
  return JSON.stringify(result);
}
function loadDatabases(key: string): LocalDatabase[] {
  try {
    const entries = JSON.parse(localStorage.getItem(key) ?? "[]") as LocalDatabase[];
    return Array.isArray(entries) ? entries.filter((item) => item && /^[a-f0-9-]{36}$/.test(item.id) && databaseName(item.name)) : [];
  } catch { return []; }
}

export function DatabaseTerminal({ language, observationRef, starterSql, runRef, lessonId, owner, guideTools }: {
  language: "zh" | "en";
  observationRef: React.RefObject<Record<string, string>>;
  starterSql?: string;
  runRef: React.RefObject<((command: DatabaseCommand) => Promise<void>) | null>;
  lessonId?: string;
  owner?: string;
  guideTools?: React.RefObject<DatabaseGuideTools | null>;
}) {
  const copy = databaseCopy[language];
  const room = roomCopy[language];
  const storageKey = "algoverse-db-lab:" + (owner ?? "guest");
  const [local, setLocal] = useState<LocalDatabase[]>([]);
  const [active, setActive] = useState(initialDatabase);
  const [catalog, setCatalog] = useState<TableName[]>([]);
  const [table, setTable] = useState<TableName>();
  const [view, setView] = useState<(typeof tabs)[number]>("query");
  const [plan, setPlan] = useState<Plan>();
  const [loadedExample, loadExample] = useState<ReplProps["loadedExample"]>();
  const [session, setSession] = useState<Session>();
  const [epoch, restart] = useState(0);
  const [serial, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [form, openForm] = useState<"database" | "table">();
  const [name, setName] = useState("");
  const [formError, setFormError] = useState("");
  const [error, setError] = useState("");
  const [observation, observe] = useState<{ id: string; trial: RuntimeTrial }>();
  const [record, setRecord] = useState<{ observationId: string; runId: string }>();
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const requestSql = useRef<((sql: string) => Promise<void>) | null>(null);
  const guideEvidence = useRef<{ seenOrders?: boolean; bucketIndex: boolean; queryRows?: number; plan?: GuidePlan }>({ bucketIndex: false });
  const storage = active === initialDatabase ? undefined : "av-dblab-" + (owner ?? "guest") + "-" + active;
  const dataset = storage ? "blank" : lessonId === "transaction-concurrency" ? "accounts" : "orders";
  const initialSql = storage ? "" : starterSql ?? (dataset === "accounts" ? "SELECT * FROM accounts ORDER BY id;" : "SELECT COUNT(*) FROM orders;");
  const selected = (entry: TableName) => table?.name === entry.name && table?.schema === entry.schema;

  useEffect(() => {
    const entries = loadDatabases(storageKey);
    setLocal(entries);
    if (!lessonId) {
      const last = localStorage.getItem(storageKey + ":active");
      if (last && entries.some(({ id }) => id === last)) setActive(last);
    }
  }, [storageKey, lessonId]);

  useEffect(() => {
    observationRef.current = {state: "starting", revision: crypto.randomUUID(), draft: initialSql};
    guideEvidence.current = { bucketIndex: false };
    loadExample(undefined);
    setSession(undefined); setBusy(false); setCatalog([]); setTable(undefined);
    setError(""); setPlan(undefined); observe(undefined); setRecord(undefined); setSaveError("");
    const worker = new Worker("/lab-runtime/repl-worker.mjs", { type: "module" });
    const requests = new Map<number, {
      kind: string; sql: string; timer: ReturnType<typeof setTimeout>;
      resolve: (value: unknown) => void; reject: (reason: Error) => void;
    }>();
    let next = 0;
    let closed = false;
    function close(reason: string) {
      closed = true;
      worker.terminate();
      for (const item of requests.values()) {
        clearTimeout(item.timer);
        item.reject(Error(reason));
      }
      requests.clear();
    }
    const request: DatabaseRequest = <T,>(kind: string, sql = "", input?: unknown) => {
      if (closed) return Promise.reject(Error("The database is closed"));
      if (queryKinds.has(kind)) {
        if (observationRef.current.state === "running") return Promise.reject(Error("Another operation is running"));
        observationRef.current = { ...observationRef.current, state: "running", revision: crypto.randomUUID() };
        setBusy(true);
      }
      return new Promise<T>((resolve, reject) => {
        const key = ++next;
        const timer = setTimeout(() => {
          observationRef.current = { ...observationRef.current, state: "timeout", error: "execution timeout" };
          close("Execution timed out");
          setError("timeout");
          setBusy(false);
        }, kind === "init" ? 30000 : 6000);
        requests.set(key, {kind, sql, timer, resolve: (result) => resolve(result as T), reject});
        worker.postMessage({ key, kind, sql, input });
      });
    };
    const refreshCatalog = () => request<TableName[]>("catalog").then((data) => {
      if (!closed) setCatalog(data);
    }).catch(() => {}); // An aborted user transaction can block the catalog until ROLLBACK.
    worker.onmessage = ({ data }) => {
      const item = requests.get(data.key);
      if (!item) return;
      clearTimeout(item.timer);
      requests.delete(data.key);
      if (data.trial) {
        observe({ id: crypto.randomUUID(), trial: data.trial });
        setRecord(undefined);
      }
      const current = observationRef.current;
      const controls = Array.isArray(data.controls) ? serializedControls(data.controls) : current.controls;
      if (item.kind === "init") {
        observationRef.current = { ...current, ...(controls && { controls }), state: data.error ? "failed" : "ready" };
      } else if (queryKinds.has(item.kind)) {
        const result = data.value?.[0];
        const runId = crypto.randomUUID();
        observationRef.current = {
          revision: runId, runId, draft: current.draft,
          ...(controls && { controls }),
          state: data.error ? "error" : "completed",
          lastSql: (data.value?.sql ?? item.sql).slice(0, 2048),
          ...(data.error ? {error: String(data.error).slice(0, 500)} : {
            columns: JSON.stringify(result?.fields?.map(({name}: {name: string}) => name) ?? []).slice(0, 800),
            rows: JSON.stringify(result?.rows?.slice(0, 12) ?? []).slice(0, 2500),
            returnedRows: String(result?.totalRows ?? result?.rows?.length ?? 0),
            affectedRows: String(data.affected ?? result?.affectedRows ?? 0),
          }),
        };
        setBusy(false);
        if (!data.error) {
          if (item.kind !== "assistant" && (item.kind !== "exec" || !/^\s*(?:SELECT|EXPLAIN)\b/i.test(item.sql))) {
            void refreshCatalog();
            refresh((serial) => serial + 1);
          }
        }
      }
      if (data.error) item.reject(Error(data.error)); else item.resolve(data.value);
    };
    worker.onerror = () => {
      observationRef.current = { state: "failed", error: "PostgreSQL worker failed" };
      close("Database worker failed");
      setBusy(false);
      setError("connection");
    };
    request("init", "", { storage, dataset }).then(async () => {
      await refreshCatalog();
      if (closed) return;
      setSession({
        request,
        repl: {waitReady: Promise.resolve(), classroomMetaCommands: true, exec: (sql) => request("exec", sql), query: (sql) => request("schema", sql)},
        assistantExec: (sql) => request("assistant", sql),
      });
    }).catch((reason) => { if (!closed) setError(reason.message); });
    return () => close("Session closed");
  }, [dataset, epoch, initialSql, observationRef, storage]);

  const registerRun = useCallback((run: ((sql: string) => Promise<void>) | null) => { requestSql.current = run; }, []);
  const onDraft = useCallback((draft: string) => { observationRef.current.draft = draft.slice(0, 2048); }, [observationRef]);
  const onInspect = useCallback((name: TableName, page: TablePage) => {
    if (name.schema !== "public" || name.name !== "orders") return;
    guideEvidence.current.seenOrders = page.rows.length > 0;
    guideEvidence.current.bucketIndex = page.indexes.some(({ definition }) => /\bUSING btree\s*\(\s*"?bucket"?\s*\)/i.test(definition));
  }, []);
  const onResponse: NonNullable<ReplProps["onResponse"]> = useCallback((response) => {
    if (!response.error && isBeginnerSelect(response.query)) guideEvidence.current.queryRows = response.results?.[0]?.rows.length;
    const result = response.results?.find(({fields}) => fields?.[0]?.name === "QUERY PLAN");
    if (!result?.rows.length) return;
    const first = result.rows[0][0];
    const measured = readBeginnerPlan(response.query, first, guideEvidence.current.bucketIndex);
    if (measured) guideEvidence.current.plan = measured;
    const source = typeof first === "string" ? result.rows.map((row) => row[0]).join("\n") : JSON.stringify(first);
    setPlan({ key: crypto.randomUUID(), plan: source, sql: response.query });
    if (/^\s*EXPLAIN\s*\([^)]*FORMAT JSON/i.test(response.query)) setView("plan");
  }, []);
  useEffect(() => {
    if (!guideTools) return;
    guideTools.current = {
      read: () => {
        const { seenOrders, ...evidence } = guideEvidence.current;
        return { room: "database", ready: Boolean(session), sample: dataset === "orders", view,
          browsing: Boolean(view === "data" && table?.schema === "public" && table.name === "orders" && seenOrders),
          ...evidence, error: observationRef.current.error ?? (error || undefined) };
      },
      loadExample: (kind) => {
        if (!session || observationRef.current.state === "running" || dataset !== "orders") return;
        setView("query");
        loadExample({ sql: kind === "query" ? beginnerSelect : beginnerExplain, key: crypto.randomUUID() });
      },
      execute: async (step) => {
        if (!session || observationRef.current.state === "running" || dataset !== "orders") throw Error("The sample database is not ready");
        const orders = { schema: "public", name: "orders" };
        if (step === "browse") {
          await session.request("table", "", { ...orders, offset: 0 });
          setTable(orders); setView("data");
        } else if (step === "index") {
          if (guideEvidence.current.bucketIndex) throw Error("The bucket index already exists");
          await session.request("change", "", { ...orders, action: "create-index", index: "orders_bucket_intro", columns: ["bucket"] });
          setTable(orders); setView("indexes");
        } else if (step === "query" || step === "baseline" || step === "compare") {
          if (!requestSql.current) throw Error("The SQL editor is not ready");
          setView("query");
          await requestSql.current(step === "query" ? beginnerSelect : beginnerPlanSql);
        } else throw Error("Unsupported database step");
      },
    };
    return () => { guideTools.current = null; };
  }, [guideTools, session, dataset, view, table, observationRef, error]);
  const createTable = useCallback(async (input: unknown) => {
    if (!session) throw Error("Open a database first");
    const created = await session.request<{ table: string }>("seed", "", input);
    setTable({ name: created.table, schema: "public" });
    setView("data");
  }, [session]);
  useEffect(() => {
    if (!session) return;
    runRef.current = async (command) => {
      if (command.kind === "database-seed") await createTable(command);
      else {
        if (!requestSql.current) throw Error("The SQL editor is not ready");
        setView("query");
        await requestSql.current(command.sql);
      }
    };
    return () => { runRef.current = null; };
  }, [runRef, session, createTable]);

  function stopCurrentSession() {
    runRef.current = null;
    observationRef.current = { state: "starting", revision: crypto.randomUUID() };
    setSession(undefined);
  }
  function chooseDatabase(id: string) {
    localStorage.setItem(storageKey + ":active", id);
    stopCurrentSession();
    setActive(id);
    setView("query");
    openForm(undefined);
  }
  function createDatabase() {
    const clean = name.trim();
    if (!databaseName(clean)) { setFormError(copy.invalidName); return; }
    const entries = loadDatabases(storageKey);
    if (entries.some((entry) => entry.name === clean)) { setFormError(copy.duplicate); return; }
    const id = crypto.randomUUID();
    const next = [...entries, { id, name: clean }];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      chooseDatabase(id);
      setLocal(next);
    } catch {
      setFormError(copy.connectionFailed);
    }
  }
  async function save() {
    if (!observation || saving) return;
    setSaving(true); setSaveError("");
    try {
      const runId = await saveBrowserTrial(observation.id, "postgres-query-plan", "query-plans", observation.trial);
      setRecord({ observationId: observation.id, runId });
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : copy.applyError);
    } finally { setSaving(false); }
  }
  const label = lessonId ? copy.course : copy.scratch;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const sendPlan = useCallback(() => {
    if (plan) frameRef.current?.contentWindow?.postMessage({ type: "database-plan/1", ...plan, language }, "*");
  }, [plan, language]);
  useEffect(sendPlan, [sendPlan]);
  return <section className="classroom-repl db-workbench" aria-label={copy.title}>
    <div className="db-workspace">
      <aside className="db-explorer" aria-label={copy.databases}>
        <div className="db-explorer-title"><h3>{copy.databases}</h3><button type="button" className="db-icon" aria-label={copy.new} title={copy.new} disabled={busy} onClick={() => {setName(""); setFormError(""); openForm("database");}}><WorkbenchIcon icon="plus" width={16} /></button></div>
        <label className="db-database-picker"><span>{copy.databases}</span><select data-guide-control="database-picker" aria-label={copy.databases} value={active} disabled={busy} onChange={(e) => chooseDatabase(e.target.value)}>
          <option value={initialDatabase}>{label}</option>{local.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select></label>
        <div className="db-explorer-title"><h3>{copy.tables} <small>{catalog.length}</small></h3>{session && <button type="button" className="db-icon" aria-label={copy.newTable} title={copy.newTable} disabled={busy} onClick={() => openForm("table")}><WorkbenchIcon icon="plus" width={16} /></button>}</div>
        {catalog.length ? <ul>{catalog.map((entry) => <li key={entry.schema + "." + entry.name}><button type="button" data-guide-control={entry.schema === "public" && entry.name === "orders" ? "orders" : undefined} aria-pressed={selected(entry)} onClick={() => {setTable(entry); setView("data");}}><small>{entry.schema}.</small>{entry.name}</button></li>)}</ul> : session && <p>{copy.noTables}</p>}
      </aside>
      <div className="db-pane">
        <div className="db-workbench-controls">
          <nav aria-label={copy.title} className="db-tabs">{tabs.map((tab) => <button type="button" data-guide-control={`tab-${tab}`} aria-pressed={view === tab} key={tab} onClick={() => setView(tab)}>{copy[tab]}</button>)}</nav>
          <div className="db-actions">
            <span className="db-engine-status" role="status" title={storage ? copy.local : copy.temporary}>{error ? copy.connectionFailed : session ? copy.ready : copy.loading}</span>
            <details className="db-more" onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }} onKeyDown={(event) => {
              if (event.key === "Escape" && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}>
              <summary className="room-icon-control" aria-label={room.more} title={room.more}><WorkbenchIcon icon="ellipsis" width={17} /></summary>
              <div><small>{storage ? copy.local : copy.temporary}</small>
                <button type="button" data-testid="reset-repl" disabled={busy} onClick={(event) => {
                  const menu = event.currentTarget.closest("details");
                  if (menu) { menu.open = false; menu.querySelector("summary")?.focus(); }
                  stopCurrentSession(); restart((count) => count + 1);
                }}>{room.restartSession}</button>
              </div>
            </details>
          </div>
        </div>
        <div className="db-content">
          {error && <p role="alert">{error === "timeout" ? copy.stop : error === "connection" ? copy.connectionFailed : error}</p>}
          {!session && !error && <p role="status">{copy.loading}</p>}
          {session && <section hidden={view !== "query"} aria-label={copy.query}>
            <p className="db-hint">{copy.queryHelp}</p>
            <Repl key={active + epoch} initialQuery={initialSql} loadedExample={loadedExample} pg={session.repl} assistantExec={session.assistantExec} registerRun={registerRun} onDraft={onDraft} onResponse={onResponse} busy={busy} theme="dark" language={language} showTime />
          </section>}
          {session && table && <div hidden={view === "query" || view === "plan"}>
            <DatabaseExplorer key={table.schema + "." + table.name} table={table} view={view === "schema" || view === "indexes" ? view : "data"} request={session.request} serial={serial} copy={copy} disabled={busy} onInspect={guideTools ? onInspect : undefined} />
          </div>}
          {session && !table && (view === "data" || view === "schema" || view === "indexes") && <p>{copy.pick}</p>}
          {view === "plan" && (plan ? <><div className="db-actions db-plan-toolbar"><span>{copy.planSource}</span>{observation && (record?.observationId === observation.id ? <Link href={"/experiments/runs/" + record.runId}>{room.viewRecordAndDiagnosis}</Link> : <button type="button" disabled={saving} onClick={save}>{room.saveLatestQueryPlan}</button>)}</div>
            {saveError && <p role="alert">{saveError}</p>}
            <iframe ref={frameRef} key={plan.key} src="/professional/database-plan/index.html" title={copy.planLabel} sandbox="allow-scripts" onLoad={sendPlan} className="db-plan-frame" />
          </> : <p>{copy.noPlan}</p>)}
          {view === "query" && observation && <div className="db-actions db-plan-toolbar">
            {record?.observationId === observation.id ? <Link href={"/experiments/runs/" + record.runId}>{room.viewRecordAndDiagnosis}</Link> : <button type="button" disabled={saving} onClick={save}>{room.saveLatestQueryPlan}</button>}
            {saveError && <p role="alert">{saveError}</p>}
          </div>}
        </div>
      </div>
    </div>
    {form && <div className="db-overlay" onKeyDown={(event) => {if (event.key === "Escape" && !busy) openForm(undefined);}}>
      <div className="db-dialog" role="dialog" aria-modal="true" aria-label={form === "database" ? copy.createDb : copy.newTable}>
        {form === "database" ? <form className="db-form" onSubmit={(e) => { e.preventDefault(); createDatabase(); }}>
          <h3>{copy.createDb}</h3><label>{copy.dbName}<input required autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
          <p>{copy.copiedName}</p>{formError && <p role="alert">{formError}</p>}
          <div className="db-actions"><button>{copy.create}</button><button type="button" onClick={() => openForm(undefined)}>{copy.cancel}</button></div>
        </form> : <CreateTable copy={copy} submit={createTable} close={() => openForm(undefined)} />}
      </div>
    </div>}
  </section>;
}
