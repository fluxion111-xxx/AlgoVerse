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
import { readWindowRanks } from "@/lib/experiments/nativeDatabaseCases";
import { databasePlanExercises } from "@/lib/experiments/databaseDeepCases";
import { DatabaseRankGraph, rankingRows, type RankRow } from "./DatabaseRankGraph";
import { DatabaseRelationsCase, relationFixtures } from "./DatabaseRelationsCase";
import { databaseName } from "../../../../../public/lab-runtime/database-operations.mjs";
import { CreateTable, DatabaseExplorer, type DatabaseRequest, type TableName, type TablePage } from "./DatabaseExplorer";
import { databaseCopy } from "./databaseCopy";
import { roomCopy } from "./roomCopy";
import "./database-workbench.css";

const Repl = dynamic(() => import("@/components/experiments/vendor/pglite-repl/Repl.js").then((module) => module.Repl), { ssr: false });
type LocalDatabase = { id: string; name: string };
type Session = { request: DatabaseRequest; repl: ClassroomDatabase; assistantExec: (sql: string) => Promise<unknown> };
type Plan = { key: string; plan: string; sql: string };
type Relationship = TableName & { column: string; targetSchema: string; targetName: string; targetColumn: string };
type CatalogTable = TableName & { columns: string[] };
type Balance = { id: number; amount: number };
type TransactionEvent = { id: number; sql: string; inTransaction: boolean; error?: string; balances: Balance[] };
const balanceQuery = "SELECT id, balance FROM public.accounts ORDER BY id";
const accountOperations = ["BEGIN", "UPDATE public.accounts SET balance = balance - 10 WHERE id = 1 AND balance >= 10 RETURNING id, balance", balanceQuery, "ROLLBACK", "COMMIT", "SAVEPOINT first_debit", "ROLLBACK TO SAVEPOINT first_debit"] as const;
const transactionCopy = {
  zh: { title: "事务时间轴", hint: "开始事务，调整账户余额，比较提交和回滚后的查询结果。", saveHint:"第一次扣款后设保存点。再次扣款，再返回保存点，观察哪些改动仍在。", read: "本次读取的余额", open: "事务中", idle: "未开启事务", actions: ["开始事务", "从账户 1 扣 10", "查看余额", "回滚", "提交", "设保存点", "回到保存点"] },
  en: { title: "Transaction timeline", hint: "Start a transaction, change the balance, then compare what you can read after a commit or rollback.", saveHint:"Create a savepoint after the first debit. Debit again, roll back to the savepoint and inspect which change remains.", read: "Balances returned", open: "Transaction open", idle: "No open transaction", actions: ["Begin transaction", "Debit account 1 by 10", "Read balances", "Roll back", "Commit", "Create savepoint", "Roll back to savepoint"] },
};
function readBalances(fields: string[], rows: unknown[][]): Balance[] {
  const idColumn = fields.indexOf("id");
  const amountColumn = fields.indexOf("balance");
  if (idColumn < 0 || amountColumn < 0) return [];
  return rows.slice(0, 12).flatMap(row => {
    const id = row[idColumn];
    const amount = row[amountColumn];
    return typeof id === "number" && typeof amount === "number" && Number.isFinite(amount) ? [{ id, amount }] : [];
  });
}
const tabs = ["diagram", "query", "data", "schema", "indexes", "plan"] as const;
const graphCopy = {
  zh: { diagram: "关系视图", inspect: "查看表", tables: "当前数据库", foreignKey: "外键", join: "示例连接条件", plan: "运行示例执行计划", noLinks: "当前表未声明外键。", comparing: "保留当前计划作对照", baseline: "对照计划", current: "当前计划", clear: "清除对照" },
  en: { diagram: "Relations", inspect: "Inspect table", tables: "Current database", foreignKey: "Foreign key", join: "Sample join condition", plan: "Run sample execution plan", noLinks: "No declared foreign keys.", comparing: "Keep this plan for comparison", baseline: "Baseline plan", current: "Current plan", clear: "Clear baseline" },
};

type PlanNode = { "Node Type"?: string; "Actual Rows"?: number; Plans?: PlanNode[] };
function planFacts(plan: Plan, language: "zh" | "en") {
  try {
    const result = JSON.parse(plan.plan)[0];
    const root = result.Plan as PlanNode;
    if (!root?.["Node Type"]) return [];
    function describe(node: PlanNode): string {
      const children = node.Plans?.map(describe) ?? [];
      return (node["Node Type"] ?? "") + (children.length === 1 ? " → " + children[0] : children.length ? " (" + children.join(", ") + ")" : "");
    }
    const values = [describe(root)];
    if (root["Actual Rows"] !== undefined) values.push(`${root["Actual Rows"]} ${language === "zh" ? "行" : "rows"}`);
    if (result["Execution Time"] !== undefined) values.push(`${result["Execution Time"]} ms`);
    return values;
  } catch { return []; }
}
const initialDatabase = "sample";
const emptyDatabase = "temporary-blank";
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

export function DatabaseTerminal({ language, observationRef, starterSql, runRef, restoreRef, lessonId, owner, guideTools, free }: {
  language: "zh" | "en";
  observationRef: React.RefObject<Record<string, string>>;
  starterSql?: string;
  runRef: React.RefObject<((command: DatabaseCommand) => Promise<void>) | null>;
  restoreRef?: React.RefObject<((sql: string, autoRun?: boolean) => Promise<void>) | null>;
  lessonId?: string;
  free?: boolean;
  owner?: string;
  guideTools?: React.RefObject<DatabaseGuideTools | null>;
}) {
  const copy = databaseCopy[language];
  const graph = graphCopy[language];
  const room = roomCopy[language];
  const storageKey = "algoverse-db-lab:" + (owner ?? "guest");
  const [local, setLocal] = useState<LocalDatabase[]>([]);
  const [active, setActive] = useState(initialDatabase);
  const [catalog, setCatalog] = useState<CatalogTable[]>([]);
  const [relations, setRelations] = useState<Relationship[]>([]);
  const [table, setTable] = useState<TableName>();
  const [view, setView] = useState<(typeof tabs)[number]>("diagram");
  const [plan, setPlan] = useState<Plan>();
  const [baseline, setBaseline] = useState<Plan>();
  const [graphError, setGraphError] = useState("");
  const [transactions, setTransactions] = useState<TransactionEvent[]>([]);
  const [rankResult, setRankResult] = useState<{rows: RankRow[]; perSection?: boolean}>({rows: []});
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
  const requestSql = useRef<Parameters<NonNullable<ReplProps["registerRun"]>>[0]>(null);
  const [runnerReady, setRunnerReady] = useState(false);
  const guideEvidence = useRef<{ seenOrders?: boolean; bucketIndex: boolean; queryRows?: number; plan?: GuidePlan }>({ bucketIndex: false });
  const storage = active === initialDatabase || active === emptyDatabase ? undefined : "av-dblab-" + (owner ?? "guest") + "-" + active;
  const draftKey = free && storage ? storageKey + ":draft:" + active : undefined;
  const exercise = storage ? undefined : databasePlanExercises[lessonId ?? ""];
  const savepointLesson = lessonId === "sql-savepoint-recovery";
  const relation = storage ? undefined : relationFixtures[lessonId ?? ""];
  const dataset = storage || active === emptyDatabase ? "blank" : relation ?? (savepointLesson || lessonId === "transaction-concurrency" ? "accounts" : lessonId === "sql-window-rank-peers" ? "scores" : "orders");
  const initialSql = dataset === "blank" ? "" : starterSql ?? (dataset === "accounts" ? "SELECT * FROM accounts ORDER BY id;" : "SELECT COUNT(*) FROM orders;");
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
    setSession(undefined); setBusy(false); setCatalog([]); setRelations([]); setTable(undefined);
    setTransactions([]);
    setRankResult({rows: []});
    setError(""); setPlan(undefined); setBaseline(undefined); setGraphError(""); observe(undefined); setRecord(undefined); setSaveError("");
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
    const refreshCatalog = () => request<{ tables: CatalogTable[]; relationships: Relationship[] }>("catalog").then((data) => {
      if (!closed) { setCatalog(data.tables); setRelations(data.relationships); }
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
        observationRef.current = { ...current, ...(controls && { controls }), inTransaction: String(Boolean(data.inTransaction)), state: data.error ? "failed" : "ready" };
      } else if (queryKinds.has(item.kind)) {
        const result = data.value?.[0];
        if (dataset === "scores" && result) {
          const rows = rankingRows(result.fields?.map((field: {name: string}) => field.name) ?? [], result.rows ?? []);
          if (rows) setRankResult({rows, perSection: item.sql === readWindowRanks(true) ? true : item.sql === readWindowRanks(false) ? false : undefined});
        }
        if (dataset === "accounts" && (item.kind === "exec" || item.kind === "assistant")) {
          const entry: TransactionEvent = { id: data.key, sql: item.sql, inTransaction: Boolean(data.inTransaction), error: data.error,
            balances: readBalances(result?.fields?.map((field: {name: string}) => field.name) ?? [], result?.rows ?? []) };
          setTransactions(previous => [...previous.slice(-29), entry]);
        }
        const runId = crypto.randomUUID();
        observationRef.current = {
          revision: runId, runId, draft: current.draft,
          ...(controls && { controls }),
          state: data.error ? "error" : "completed", inTransaction: String(Boolean(data.inTransaction)),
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
    request("init", "", { storage, dataset, free }).then(async () => {
      await refreshCatalog();
      if (closed) return;
      if (dataset === "accounts") {
        const page = await request<TablePage>("table", "", {schema: "public", name: "accounts", offset: 0});
        if (closed) return;
        setTransactions([{ id: 0, sql: "public.accounts", inTransaction: false,
          balances: readBalances(["xmin", ...page.columns.map(field => field.name)], page.rows) }]);
      }
      if (dataset === "scores") {
        await request("exec", readWindowRanks(true));
        if (closed) return;
      }
      setSession({
        request,
        repl: {waitReady: Promise.resolve(), classroomMetaCommands: true, exec: (sql) => request("exec", sql), query: (sql) => request("schema", sql)},
        assistantExec: (sql) => request("assistant", sql),
      });
      if (draftKey) {
        try {
          const draft = localStorage.getItem(draftKey);
          if (draft !== null && draft.length <= 12000) loadExample({ sql: draft, key: crypto.randomUUID() });
        } catch { /* The database stays available when draft storage is disabled. */ }
      }
    }).catch((reason) => { if (!closed) setError(reason.message); });
    return () => close("Session closed");
  }, [dataset, draftKey, epoch, free, initialSql, observationRef, storage]);

  const registerRun = useCallback<NonNullable<ReplProps["registerRun"]>>((run) => {
    requestSql.current = run;
    setRunnerReady(Boolean(run));
  }, []);
  const onDraft = useCallback((draft: string) => {
    observationRef.current.draft = draft.slice(0, 2048);
    if (draftKey && draft.length <= 12000) {
      try { localStorage.setItem(draftKey, draft); } catch { /* Ignore browser storage limits. */ }
    }
  }, [draftKey, observationRef]);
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
    if (restoreRef) {
      restoreRef.current = async (nextSql: string, autoRun = false) => {
        const cleanSql = nextSql.trim();
        if (!cleanSql) return;
        setView("query");
        observationRef.current.draft = cleanSql.slice(0, 2048);
        loadExample({ sql: cleanSql, key: crypto.randomUUID() });
        if (autoRun && requestSql.current) {
          await requestSql.current(cleanSql);
        }
      };
    }
    return () => {
      runRef.current = null;
      if (restoreRef) restoreRef.current = null;
    };
  }, [runRef, restoreRef, observationRef, session, createTable]);

  function stopCurrentSession() {
    runRef.current = null;
    observationRef.current = { state: "starting", revision: crypto.randomUUID() };
    setSession(undefined);
  }
  function chooseDatabase(id: string) {
    localStorage.setItem(storageKey + ":active", id);
    stopCurrentSession();
    setActive(id);
    setView("diagram");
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
  const txCopy = transactionCopy[language];
  const transactionOpen = transactions.at(-1)?.inTransaction ?? false;
  const sampleJoin = dataset === "orders" && [["customers", "id"], ["orders", "customer_id"]].every(([name, column]) =>
    catalog.some(entry => entry.name === name && entry.schema === "public" && entry.columns.includes(column)));
  const graphEdges = relations.map(edge => ({ ...edge, inferred: false }));
  if (sampleJoin && !relations.some(edge => edge.schema === "public" && edge.name === "orders" && edge.column === "customer_id" && edge.targetSchema === "public" && edge.targetName === "customers" && edge.targetColumn === "id")) {
    graphEdges.push({ schema: "public", name: "orders", column: "customer_id", targetSchema: "public", targetName: "customers", targetColumn: "id", inferred: true });
  }
  function inspect(entry: TableName) {
    setTable({schema: entry.schema, name: entry.name});
    setView("data");
  }
  async function showSamplePlan(query?: string) {
    if (!requestSql.current) return;
    setGraphError("");
    try {
      const sample = query ?? starterSql?.replace(/^\s*EXPLAIN\s+(?:ANALYZE\s+)?/i, "");
      await requestSql.current(sample ? "EXPLAIN (ANALYZE, FORMAT JSON) " + sample : beginnerPlanSql, "manual");
    } catch (reason) { setGraphError(reason instanceof Error ? reason.message : copy.applyError); }
  }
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
          <option value={initialDatabase}>{label}</option>
          {free && <option value={emptyDatabase}>{language === "en" ? "Empty temporary database" : "空白临时库"}</option>}
          {local.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select></label>
        <div className="db-explorer-title"><h3>{copy.tables} <small>{catalog.length}</small></h3>{session && <button type="button" className="db-icon" aria-label={copy.newTable} title={copy.newTable} disabled={busy} onClick={() => openForm("table")}><WorkbenchIcon icon="plus" width={16} /></button>}</div>
        {catalog.length ? <ul>{catalog.map((entry) => <li key={entry.schema + "." + entry.name}><button type="button" data-guide-control={entry.schema === "public" && entry.name === "orders" ? "orders" : undefined} aria-pressed={selected(entry)} onClick={() => {setTable(entry); setView("data");}}><small>{entry.schema}.</small>{entry.name}</button></li>)}</ul> : session && view !== "diagram" && <p>{copy.noTables}</p>}
      </aside>
      <div className="db-pane">
        <div className="db-workbench-controls">
          <nav aria-label={copy.title} className="db-tabs">{tabs.map((tab) => <button type="button" data-guide-control={`tab-${tab}`} aria-pressed={view === tab} key={tab} onClick={() => setView(tab)}>{tab === "diagram" ? graph.diagram : copy[tab]}</button>)}</nav>
          <div className="db-actions">
            {exercise?.queries.map((sql, index) => <button type="button" key={sql} data-plan-variant={index}
              disabled={busy || !runnerReady} title={sql} onClick={() => void showSamplePlan(sql)}>
              {exercise.labels[language][index]}
            </button>)}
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
          {session && view === "diagram" && <section className="db-relation-graph" aria-label={graph.diagram} data-db-graph>
            <h3>{graph.tables}</h3>
            <div className="db-relation-tables">{catalog.map(entry => <button key={entry.schema + "." + entry.name} type="button"
              aria-label={graph.inspect + " " + entry.name} onClick={() => inspect(entry)}>
              <WorkbenchIcon icon="layout-grid" width={16} /><span><small>{entry.schema}</small><strong>{entry.name}</strong><small className="db-relation-fields">{entry.columns.join(", ")}</small></span>
            </button>)}</div>
            {!catalog.length && <p>{copy.noTables}</p>}
            {graphEdges.map((edge, index) => <div className={"db-relation-edge" + (edge.inferred ? " inferred" : "")} key={index}>
              <button type="button" onClick={() => inspect(edge)}><code>{edge.schema}.{edge.name}.{edge.column}</code></button>
              <span>{edge.inferred ? graph.join : graph.foreignKey}</span>
              <button type="button" onClick={() => inspect({schema: edge.targetSchema, name: edge.targetName})}><code>{edge.targetSchema}.{edge.targetName}.{edge.targetColumn}</code></button>
            </div>)}
            {catalog.length > 0 && !relations.length && <p>{graph.noLinks}</p>}
            {sampleJoin && !exercise && <button className="db-sample-plan" data-guide-avoid type="button" disabled={busy || !runnerReady} onClick={() => void showSamplePlan()}>{graph.plan}</button>}
            {!storage && lessonId === "sql-anti-null" && <DatabaseRelationsCase fixture="exclusion" request={session.request} language={language}/>}
            {relation && session && <DatabaseRelationsCase fixture={relation} request={session.request} language={language}/>}
            {dataset === "accounts" && <section className="db-transaction" aria-label={txCopy.title}>
              <h3>{txCopy.title}</h3><p>{savepointLesson ? txCopy.saveHint : txCopy.hint}</p>
              <div className="db-actions">{(savepointLesson ? [0, 1, 5, 6, 2, 3, 4] : [0, 1, 2, 3, 4]).map(index => <button type="button" key={index}
                disabled={busy || !runnerReady || (index === 0 && transactionOpen) || (index !== 0 && index !== 2 && !transactionOpen)}
                onClick={() => { setGraphError(""); void requestSql.current?.(accountOperations[index], "manual").catch(reason => setGraphError(String(reason.message ?? reason))); }}>{txCopy.actions[index]}</button>)}</div>
              <ol aria-live="polite">{transactions.map(event => <li key={event.id}><code>{event.sql}</code><span>{event.inTransaction ? txCopy.open : txCopy.idle}</span>
                {event.error && <p>{event.error}</p>}
                {event.balances.length > 0 && <ul aria-label={txCopy.read}>{event.balances.map(balance => <li key={balance.id}>
                  <small>#{balance.id}</small><meter min={0} max={Math.max(1, ...event.balances.map(item => item.amount))} value={balance.amount} aria-label={"#" + balance.id} /><strong>{balance.amount}</strong>
                </li>)}</ul>}
              </li>)}</ol>
            </section>}
            {dataset === "scores" && <DatabaseRankGraph {...rankResult} busy={busy || !runnerReady} language={language} run={async sql => {
              if (!requestSql.current) throw Error(copy.loading);
              await requestSql.current(sql, "manual");
            }} />}
            {graphError && <p role="alert">{graphError}</p>}
          </section>}
          {session && <section hidden={view !== "query"} aria-label={copy.query}>
            <p className="db-hint">{copy.queryHelp}</p>
            <Repl key={active + epoch} initialQuery={initialSql} loadedExample={loadedExample} pg={session.repl} assistantExec={session.assistantExec} registerRun={registerRun} onDraft={onDraft} onResponse={onResponse} busy={busy} theme="dark" language={language} showTime />
          </section>}
          {session && table && <div hidden={view === "query" || view === "plan" || view === "diagram"}>
            <DatabaseExplorer key={table.schema + "." + table.name} table={table} view={view === "schema" || view === "indexes" ? view : "data"} request={session.request} serial={serial} copy={copy} disabled={busy} onInspect={guideTools ? onInspect : undefined} />
          </div>}
          {session && !table && (view === "data" || view === "schema" || view === "indexes") && <p>{copy.pick}</p>}
          {view === "plan" && graphError && <p role="alert">{graphError}</p>}
          {view === "plan" && (plan ? <><div className="db-actions db-plan-toolbar"><span>{copy.planSource}</span>{planFacts(plan, language).length > 0 && <button type="button" onClick={() => setBaseline(plan)}>{graph.comparing}</button>}{observation && (record?.observationId === observation.id ? <Link href={"/experiments/runs/" + record.runId}>{room.viewRecordAndDiagnosis}</Link> : <button type="button" disabled={saving} onClick={save}>{room.saveLatestQueryPlan}</button>)}</div>
            {baseline && <div className="db-plan-comparison" data-db-comparison>
              <span>{graph.baseline} <strong>{planFacts(baseline, language).join(" · ")}</strong></span>
              <span>{graph.current} <strong>{planFacts(plan, language).join(" · ") || "—"}</strong></span>
              <button type="button" onClick={() => setBaseline(undefined)}>{graph.clear}</button>
            </div>}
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
