import "server-only";
import { isDeepStrictEqual } from "node:util";
import { isLabPublished } from "@/lib/labQuality";
import { runtimeLabs, type RuntimeRun, type RuntimeTrial } from "@/lib/runtimeTrial";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { link, mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { cookies } from "next/headers";
import { createPathfindingConfig, getExperimentEngine, pathfindingEngine, type EngineId, type ExperimentConfig, type ExperimentResults } from "@/lib/experimentEngines";
import type { CreatorPlanIntent } from "@/lib/experimentCreator";
import type { AgentTask, TutorContext, TutorConversationSummary } from "@/lib/experimentAgent";
import { experimentEvidence } from "@/lib/experiments/evidence";
import type { ComparisonRun } from "@/lib/experiments/runComparison";
import type { PracticeAttempts, PracticeDetail, PracticeDetails } from "@/lib/knowledgePractice";
import type { ExperimentReport, ExperimentSnapshot } from "@/lib/experiments/snapshotTypes";
import { quickStartQuestion, type Diagnosis, type QuickStartPlan } from "@/lib/quickStart";
import { agentWorkbenchLink } from "@/lib/navigation";
import { isWorkbenchFocus, type WorkbenchHistoryItem, type WorkbenchView } from "@/lib/workbenchHistory";
import { parseEvidencePosition } from "@/lib/experiments/evidencePosition";
import { identityEnabled } from "@/lib/auth/config";
import { currentIdentity } from "@/lib/auth/server";
import { localIdentityEnabled } from "@/lib/auth/local";
import { adaptEvidenceRun, referenceFor, resolveEvidence } from "@/lib/experiments/runEvidence";
import { businessPostgresEnabled, businessDatabase, businessRecordPath, businessRecordAddress } from "./businessDatabase";
import { businessOwner } from "./businessIdentity";
import { localRecordAddress, localRecordOwner, localRecordPath, localRecords } from "./localRecords";

const visitorCookie = "algoverse_visitor";
const secureVisitorCookie = "__Host-algoverse_visitor";
// Cookies are shared across ports. The preview must not replace the legacy
// site's active workbench pointers even when both run on 127.0.0.1.
const recordCookiePrefix = localIdentityEnabled() ? "algoverse_mongo" : businessPostgresEnabled() ? "algoverse_business" : "algoverse";
const taskCookie = recordCookiePrefix + "_task";
const workflowCookie = recordCookiePrefix + "_workflow";
const agentCookie = recordCookiePrefix + "_agent";

const usesRecordDatabase = () => localIdentityEnabled() || businessPostgresEnabled();
const recordDatabase = async () => localIdentityEnabled() ? localRecords : businessDatabase();
const recordAddress = (path: string) => localIdentityEnabled() ? localRecordAddress(path) : businessRecordAddress(path);

export type ExperimentSession = {
  id: string;
  question: string;
  engineId: EngineId;
  engineVersion: number;
  config: ExperimentConfig;
  revision?: number;
  createdAt: string;
  source?: { type: "quick-start"; model: string }
    | { type: "creator"; model: string; revisedFrom?: string; intent?: CreatorPlanIntent }
    | { type: "agent"; taskId: string }
    | { type: "workbench" };
};

type WorkflowRevision = {
  revision: number;
  question: string;
  plan?: ExperimentSession;
  previousPlan?: ExperimentSession;
};

type QuickStartDraft = Pick<ExperimentSession, "id" | "question" | "createdAt"> & { runId: string; seed: number };
type Confirmation = { confirmedAt: string };

export type ExperimentRun = {
  id: string;
  session: ExperimentSession;
  confirmedAt: string;
  completedAt: string;
  results: ExperimentResults;
  topicId?: string;
  hypothesis?: string;
};

function isRecordId(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
}

function ownerDirectory(owner: string) {
  const root = process.env.ALGOVERSE_DATA_DIR ?? resolve(process.cwd(), ".algoverse-data");
  const ownerFolder = createHash("sha256").update(owner).digest("hex");
  return resolve(root, ownerFolder);
}

function recordPath(owner: string, collection: string, id: string) {
  if (localIdentityEnabled()) return localRecordPath(owner, collection, id);
  if (businessPostgresEnabled()) return businessRecordPath(owner, collection, id);
  return resolve(ownerDirectory(owner), collection, id + ".json");
}

async function readRecord<T>(path: string): Promise<T | null> {
  if (usesRecordDatabase()) {
    const { owner, namespace, key } = recordAddress(path);
    return (await recordDatabase()).read<T>(owner, namespace, key);
  }
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function recordStat(path: string) {
  if (!usesRecordDatabase()) return stat(path);
  const { owner, namespace, key } = recordAddress(path);
  return { mtime: await (await recordDatabase()).mtime(owner, namespace, key) };
}

async function writeOnce<T>(path: string, record: T): Promise<T> {
  if (usesRecordDatabase()) {
    const { owner, namespace, key } = recordAddress(path);
    return (await (await recordDatabase()).once(owner, namespace, key, record)).value;
  }
  await mkdir(dirname(path), { recursive: true });
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temp, JSON.stringify(record), { flag: "wx", mode: 0o600 });
    // Publish a complete record atomically without overwriting a concurrent submission.
    try {
      await link(temp, path);
      return record;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const saved = await readRecord<T>(path);
      if (saved === null) throw error;
      return saved;
    }
  } finally {
    await rm(temp, { force: true });
  }
}

async function authenticatedOwner() {
  if (!identityEnabled()) return null;
  const identity = await currentIdentity();
  return identity ? "oidc.v1." + createHash("sha256").update(JSON.stringify([
    identity.principal.issuer, identity.principal.subject,
  ])).digest("hex") : null;
}

async function visitor() {
  if (localIdentityEnabled()) return localRecordOwner();
  if (businessPostgresEnabled()) return businessOwner();
  const account = await authenticatedOwner();
  if (account) return account;
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production" ? jar.get(secureVisitorCookie)?.value : undefined;
  // Keep existing browser histories accessible under their original directory hashes.
  const legacy = jar.get(visitorCookie)?.value;
  const owner = secure ?? legacy;
  const pattern = secure === undefined ? /^[0-9a-f]{64}$/ : /^(?:v1\.)?[0-9a-f]{64}$/;
  if (!owner || !pattern.test(owner)) return null;
  try {
    return (await stat(/* turbopackIgnore: true */ ownerDirectory(owner))).isDirectory() ? owner : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function ensureVisitor() {
  if (usesRecordDatabase()) {
    const owner = await (localIdentityEnabled() ? localRecordOwner(true) : businessOwner(true));
    if (!owner) throw new Error("Business owner required");
    return owner;
  }
  const account = await authenticatedOwner();
  if (account) {
    await mkdir(ownerDirectory(account), { recursive: true, mode: 0o700 });
    return account;
  }
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  const name = secure ? secureVisitorCookie : visitorCookie;
  const currentOwner = await visitor();
  const owner = currentOwner ?? (secure ? "v1." : "") + randomBytes(32).toString("hex");
  if (!currentOwner) await mkdir(ownerDirectory(owner), { recursive: true, mode: 0o700 });
  if (jar.get(name)?.value !== owner) {
    jar.set(name, owner, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return owner;
}

export async function recordOperationKey(operation: string) {
  const owner = await visitor();
  if (!owner) throw new Error("Missing experiment record owner");
  return `${owner}:${operation}`;
}

export async function rememberExperimentTask(sessionId: string, runId?: string) {
  const jar = await cookies();
  const previousAI = jar.get(workflowCookie) ? null : await getActiveAIWorkflow();
  const options = {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30,
  } as const;
  const value = runId ? `${sessionId}:${runId}` : sessionId;
  if (runId) jar.set(taskCookie, value, options);
  const workflow = await getExperimentWorkflow(sessionId);
  if (workflow?.isAI) {
    const run = runId ? await getExperimentRun(runId) : null;
    if (!runId || (run && (run.session.revision ?? 0) === workflow.revision)) jar.set(workflowCookie, value, options);
  } else if (previousAI) {
    jar.set(workflowCookie, previousAI.runId ? `${previousAI.sessionId}:${previousAI.runId}` : previousAI.sessionId, options);
  }
}

export async function getActiveExperimentTask() {
  const [sessionId, runId] = ((await cookies()).get(taskCookie)?.value ?? "").split(":");
  const record = await getExperimentWorkflow(sessionId);
  if (!record) return null;
  const run = runId ? await getExperimentRun(runId) : null;
  return { sessionId, runId: run?.session.id === sessionId ? run.id : undefined };
}

export async function getActiveAIWorkflow() {
  const jar = await cookies();
  const [sessionId, runId] = (jar.get(workflowCookie)?.value ?? jar.get(taskCookie)?.value ?? "").split(":");
  const record = await getExperimentWorkflow(sessionId);
  if (!record?.isAI) return null;
  const run = runId ? await getExperimentRun(runId) : null;
  return {
    sessionId,
    runId: run?.session.id === sessionId && (run.session.revision ?? 0) === record.revision ? run.id : undefined,
  };
}

function revisionPath(owner: string, id: string, revision: number) {
  return recordPath(owner, `revisions/${id}`, String(revision));
}

export async function getExperimentWorkflow(id: unknown, requestedRevision?: number) {
  const owner = await visitor();
  if (!owner || !isRecordId(id)) return null;
  const [draft, legacy] = await Promise.all([
    readRecord<WorkflowRevision>(recordPath(owner, "workflow-drafts", id)),
    readRecord<ExperimentSession>(recordPath(owner, "sessions", id)),
  ]);
  if (!draft && !legacy) return null;
  const initial = draft ?? { revision: 0, question: legacy!.question, plan: legacy! };
  let revision = requestedRevision;
  if (revision === undefined) {
    try {
      const files = await collectionFiles(owner, `revisions/${id}`);
      revision = files.reduce((latest, file) => /^[1-9]\d*\.json$/.test(file) ? Math.max(latest, Number(file.slice(0, -5))) : latest, 0);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      revision = 0;
    }
  }
  const current = revision === 0 ? initial : await readRecord<WorkflowRevision>(revisionPath(owner, id, revision));
  if (!current) return null;
  return { ...current, id, isAI: !!draft || [current.plan, current.previousPlan, legacy].some(
    (plan) => plan?.source?.type === "creator" || plan?.source?.type === "quick-start",
  ) };
}

export async function createWorkflowDraft(question: string) {
  const owner = await ensureVisitor();
  const id = randomUUID();
  await writeOnce<WorkflowRevision>(recordPath(owner, "workflow-drafts", id), { revision: 0, question });
  return id;
}

export async function saveWorkflowRevision(id: string, expected: number, question: string,
  configuration?: Pick<ExperimentSession, "engineId" | "engineVersion" | "config" | "source">) {
  const owner = await visitor();
  const current = await getExperimentWorkflow(id);
  if (!owner || !current || current.revision !== expected) return null;
  if (!configuration && current.question === question) return expected;
  if (configuration && (!isLabPublished(configuration.engineId) ||
    !getExperimentEngine(configuration.engineId, configuration.engineVersion)?.validate(configuration.config))) return null;
  const revision = expected + 1;
  const next: WorkflowRevision = configuration
    ? { revision, question, plan: { ...configuration, id, revision, question, createdAt: new Date().toISOString() } }
    : { revision, question, previousPlan: current.plan ?? current.previousPlan };
  // Database backends deserialize the winning record. A nonce distinguishes simultaneous writers.
  const candidate = { ...next, writeId: randomUUID() };
  const written = await writeOnce(revisionPath(owner, id, revision), candidate);
  return written.writeId === candidate.writeId ? revision : null;
}

type RunSummary = Pick<ExperimentRun, "id" | "completedAt"> & { engineId: string };
type Completion = { count: number; latest: RunSummary };
export type LearningProgress = {
  byEngine: Partial<Record<string, Completion>>;
  byTopic: Partial<Record<string, Completion>>;
  readTopics: ReadonlySet<string>;
  practice: PracticeAttempts;
  practiceDetails: PracticeDetails;
  recent: RunSummary[];
};

async function collectionFiles(owner: string, collection: string) {
  if (usesRecordDatabase()) return (await recordDatabase()).list(owner, collection);
  try { return await readdir(dirname(recordPath(owner, collection, "index"))); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function hasReadTopic(id: string) {
  const owner = await visitor();
  if (!owner) return false;
  const { getKnowledgeTopic } = await import("@/lib/knowledge");
  return !!getKnowledgeTopic(id) && !!await readRecord(recordPath(owner, "read-topics", id));
}

export async function setReadTopic(id: string, read: boolean) {
  const { getKnowledgeTopic } = await import("@/lib/knowledge");
  if (!getKnowledgeTopic(id)) return;
  const owner = read ? await ensureVisitor() : await visitor();
  if (!owner) return;
  const file = recordPath(owner, "read-topics", id);
  if (read) await writeOnce(file, { readAt: new Date().toISOString() });
  else if (usesRecordDatabase()) {
    const { owner, namespace, key } = recordAddress(file);
    await (await recordDatabase()).remove(owner, namespace, key);
  } else await rm(file, { force: true });
}

export async function submitKnowledgeExercise(topicId: string, exerciseId: string, selection: unknown) {
  const { gradeKnowledgeExercise, practiceSelection } = await import("@/lib/knowledgePractice");
  const result = gradeKnowledgeExercise(topicId, exerciseId, selection);
  if (!result) return null;
  const owner = await ensureVisitor();
  await replaceRecord(recordPath(owner, "practice", `${topicId}.${exerciseId}`), {
    correct: result.correct, attemptedAt: new Date().toISOString(),
    ...(!result.correct && { selectedOptions: practiceSelection(topicId, exerciseId, selection) }),
  });
  return result;
}

export async function getTopicPractice(topicId: string, exerciseIds: readonly string[]) {
  const owner = await visitor();
  if (!owner || !exerciseIds.length) return {};
  const { hasPracticeExercise } = await import("@/lib/knowledgePractice");
  const entries = await Promise.all(exerciseIds.filter((id) => hasPracticeExercise(topicId, id)).map(async (id) => {
    const attempt = await readRecord<{ correct: boolean }>(recordPath(owner, "practice", `${topicId}.${id}`));
    return [id, attempt?.correct] as const;
  }));
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, boolean] => typeof entry[1] === "boolean"));
}

function countRun(previous: Completion | undefined, run: RunSummary): Completion {
  const latest = !previous || run.completedAt > previous.latest.completedAt ? run : previous.latest;
  return { count: (previous?.count ?? 0) + 1, latest };
}

type StoredRun = ExperimentRun | RuntimeRun;
function isBrowserRun(run: StoredRun): run is RuntimeRun {
  return "format" in run && run.format === "runtime-trial-v1";
}
async function* readRunBatches(owner: string) {
  const files = await collectionFiles(owner, "runs");
  const ids = files.filter((file) => file.endsWith(".json")).map((file) => file.slice(0, -5)).filter(isRecordId);
  for (let offset = 0; offset < ids.length; offset += 16) {
    yield await Promise.all(ids.slice(offset, offset + 16).map((id) => readRecord<StoredRun>(recordPath(owner, "runs", id))));
  }
}

async function collectRecentRuns(owner: string, onRun?: (run: RunSummary, topicId?: string) => void) {
  const recent: RunSummary[] = [];
  for await (const runs of readRunBatches(owner)) {
    for (const saved of runs) {
      if (!saved) continue;
      if (!isBrowserRun(saved) && !getExperimentEngine(saved.session.engineId, saved.session.engineVersion)) continue;
      const summary = { id: saved.id, completedAt: saved.completedAt, engineId: isBrowserRun(saved) ? saved.experimentId : saved.session.engineId };
      onRun?.(summary, saved.topicId);
      recent.push(summary);
    }
    recent.sort((a, b) => b.completedAt.localeCompare(a.completedAt) || a.id.localeCompare(b.id));
    recent.splice(12);
  }
  return recent;
}

export async function getLabHistory(engineId?: string) {
  const owner = await visitor();
  const items: RunSummary[] = [];
  if (owner) await collectRecentRuns(owner, entry => {
    if (!engineId || engineId === entry.engineId) items.push(entry);
  });
  return items.sort((a, b) => b.completedAt.localeCompare(a.completedAt) || a.id.localeCompare(b.id));
}

export async function getRecentExperimentRuns() {
  const owner = await visitor();
  return owner ? collectRecentRuns(owner) : [];
}

export async function getComparableExperimentRuns(run: ExperimentRun, includeLater = false): Promise<ComparisonRun[]> {
  const { session, topicId } = run;
  if (session.source?.type === "agent") {
    const task = await getAgentTask(session.source.taskId);
    return task?.runs.some(({ id }) => id === run.id) ? task.runs : [];
  }
  const owner = await visitor();
  if (!owner) return [];
  const rounds: (ComparisonRun & { completedAt: string })[] = [];
  for await (const runs of readRunBatches(owner)) {
    for (const saved of runs) {
      if (!saved || isBrowserRun(saved) || saved.topicId !== topicId || saved.session.engineId !== session.engineId || saved.session.engineVersion !== session.engineVersion) continue;
      const sameScope = session.source?.type === "workbench"
        ? saved.session.source?.type === "workbench" : saved.session.id === session.id;
      if (!sameScope) continue;
      rounds.push({ id: saved.id, tool: saved.session.engineId, version: saved.session.engineVersion,
        config: saved.session.config, metrics: experimentEvidence(saved.results), completedAt: saved.completedAt });
    }
  }
  rounds.sort((a, b) => a.completedAt.localeCompare(b.completedAt) || a.id.localeCompare(b.id));
  const current = rounds.findIndex(({ id }) => id === run.id);
  if (current < 0) return [];
  const limit = includeLater ? 12 : 5;
  const start = includeLater
    ? Math.min(current, Math.max(0, rounds.length - limit))
    : Math.max(0, current - limit + 1);
  return rounds.slice(start, start + limit).map((round, index) => ({ ...round, round: start + index + 1 }));
}

export async function getLearningProgress(): Promise<LearningProgress> {
  const owner = await visitor();
  const progress: LearningProgress = { byEngine: {}, byTopic: {}, readTopics: new Set(), practice: {}, practiceDetails: {}, recent: [] };
  if (!owner) return progress;
  const { getExperimentTopic } = await import("@/lib/knowledge");
  const [recent, activity] = await Promise.all([
    collectRecentRuns(owner, (run, topicId) => {
      const { engineId } = run;
      progress.byEngine[engineId] = countRun(progress.byEngine[engineId], run);
      const engine = getExperimentEngine(engineId);
      const linked = engine ? getExperimentTopic(topicId, engine.id) : runtimeLabs.find(lab => lab.id === engineId && lab.topicIds.some(id => id === topicId));
      if (topicId && linked) progress.byTopic[topicId] = countRun(progress.byTopic[topicId], run);
    }),
    collectLearningActivity(owner, false),
  ]);
  return { ...progress, recent, readTopics: activity.readTopics, practice: activity.practice, practiceDetails: activity.practiceDetails };
}

type LearningActivity = Pick<LearningProgress, "readTopics" | "practice" | "practiceDetails"> & {
  byTopic: Record<string, never>;
  activityAt: Map<string, string>;
};

export async function getLearningActivity(includeRecency = true) {
  return collectLearningActivity(await visitor(), includeRecency);
}

async function collectLearningActivity(owner: string | null, includeRecency: boolean): Promise<LearningActivity> {
  const activity: LearningActivity = { readTopics: new Set(), practice: {}, practiceDetails: {}, byTopic: {}, activityAt: new Map() };
  if (!owner) return activity;
  const { getKnowledgeTopic } = await import("@/lib/knowledge");
  const [readings, practiceFiles] = await Promise.all([collectionFiles(owner, "read-topics"), collectionFiles(owner, "practice")]);
  const readTopics = readings.filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -5)).filter((id) => getKnowledgeTopic(id));
  activity.readTopics = new Set(readTopics);
  function remember(id: string, date?: string) {
    if (!includeRecency || typeof date !== "string") return;
    const time = Date.parse(date);
    if (!Number.isFinite(time)) return;
    const normalized = new Date(time).toISOString();
    if (normalized > (activity.activityAt.get(id) ?? "")) activity.activityAt.set(id, normalized);
  }
  if (includeRecency) {
    for (let offset = 0; offset < readTopics.length; offset += 16) {
      await Promise.all(readTopics.slice(offset, offset + 16).map(async (id) => {
        const record = await readRecord<{ readAt?: string }>(recordPath(owner, "read-topics", id));
        remember(id, record?.readAt);
      }));
    }
  }
  if (practiceFiles.length) {
    const { hasPracticeExercise } = await import("@/lib/knowledgePractice");
    for (let offset = 0; offset < practiceFiles.length; offset += 16) {
      await Promise.all(practiceFiles.slice(offset, offset + 16).map(async (filename) => {
        const match = /^([a-z0-9-]+)\.([a-z0-9-]+)\.json$/.exec(filename);
        if (!match) return;
        const [, topicId, exerciseId] = match;
        if (!hasPracticeExercise(topicId, exerciseId)) return;
        const attempt = await readRecord<PracticeDetail & { correct: boolean }>(recordPath(owner, "practice", `${topicId}.${exerciseId}`));
        if (typeof attempt?.correct !== "boolean") return;
        (activity.practice[topicId] ??= {})[exerciseId] = attempt.correct;
        remember(topicId, attempt.attemptedAt);
        if (!attempt.correct && (attempt.attemptedAt || attempt.selectedOptions)) {
          (activity.practiceDetails[topicId] ??= {})[exerciseId] = {
            attemptedAt: attempt.attemptedAt, selectedOptions: attempt.selectedOptions,
          };
        }
      }));
    }
  }
  return activity;
}

async function createSession(question: string, engineId: EngineId, engineVersion: number, config: ExperimentConfig, source?: ExperimentSession["source"]) {
  const engine = getExperimentEngine(engineId, engineVersion);
  if (!engine?.validate(config) || !isLabPublished(engine.id)) throw new Error("Invalid experiment config");
  const owner = await ensureVisitor();
  const id = randomUUID();
  return writeOnce<ExperimentSession>(recordPath(owner, "sessions", id), {
    id, question, engineId, engineVersion, config, createdAt: new Date().toISOString(), source,
  });
}

export async function createAIExperimentSession(question: string, engineId: EngineId, version: number, config: ExperimentConfig, model: string, intent: CreatorPlanIntent) {
  return createSession(question, engineId, version, config, { type: "creator", model, intent });
}

export async function createWorkbenchSession(question: string, engineId: EngineId, version: number, config: ExperimentConfig) {
  return createSession(question, engineId, version, config, { type: "workbench" });
}

export async function startQuickStart() {
  const owner = await ensureVisitor();
  const id = randomUUID();
  return writeOnce<QuickStartDraft>(recordPath(owner, "quick-starts", id), {
    id, question: quickStartQuestion, createdAt: new Date().toISOString(),
    runId: randomUUID(), seed: randomBytes(4).readUInt32BE(0),
  });
}

export async function getQuickStart(id: unknown) {
  const owner = await visitor();
  if (!owner || !isRecordId(id)) return null;
  const draft = await readRecord<QuickStartDraft>(recordPath(owner, "quick-starts", id));
  if (!draft) return null;
  const [session, run] = await Promise.all([
    readRecord<ExperimentSession>(recordPath(owner, "sessions", id)),
    readRecord<ExperimentRun>(recordPath(owner, "runs", draft.runId)),
  ]);
  return { draft, session, run };
}

export async function saveQuickStartPlan(id: string, plan: QuickStartPlan, model: string) {
  const owner = await visitor();
  const record = await getQuickStart(id);
  if (!owner || !record) return null;
  const { draft } = record;
  const engine = pathfindingEngine;
  if (!engine || engine.domain !== plan.domain) return null;
  const config = createPathfindingConfig(draft.seed, plan.difficulty, plan.goal);
  if (!engine.validate(config)) return null;
  return writeOnce<ExperimentSession>(recordPath(owner, "sessions", draft.id), {
    id: draft.id, question: draft.question, createdAt: draft.createdAt,
    engineId: engine.id, engineVersion: engine.version, config, source: { type: "quick-start", model },
  });
}

export async function getExperimentSession(id: unknown, revision?: number) {
  const owner = await visitor();
  if (!owner || !isRecordId(id)) return null;
  const session = (await getExperimentWorkflow(id, revision))?.plan;
  if (!session) return null;
  const confirmation = await readRecord<Confirmation>(confirmationPath(owner, session));
  return { session, confirmedAt: confirmation?.confirmedAt ?? null };
}

function confirmationPath(owner: string, session: ExperimentSession) {
  return session.revision ? recordPath(owner, `confirmations/${session.id}`, String(session.revision))
    : recordPath(owner, "confirmations", session.id);
}

export async function confirmExperimentSession(id: unknown, revision?: number) {
  const owner = await visitor();
  if (!owner || !isRecordId(id)) return null;
  const session = (await getExperimentWorkflow(id, revision))?.plan;
  if (!session || !isLabPublished(session.engineId) || !getExperimentEngine(session.engineId, session.engineVersion)?.validate(session.config)) return null;
  await writeOnce<Confirmation>(confirmationPath(owner, session), { confirmedAt: new Date().toISOString() });
  return session;
}

export async function runExperimentSession(id: unknown, runId: unknown, revision?: number, topicId?: string, hypothesis?: string) {
  const owner = await visitor();
  if (!owner || !isRecordId(id) || !isRecordId(runId)) return null;
  const snapshot = await getExperimentSession(id, revision);
  if (!snapshot?.confirmedAt) return null;
  const { session, confirmedAt } = snapshot;
  const path = recordPath(owner, "runs", runId);
  const existing = await readRecord<StoredRun>(path);
  const matches = (saved: StoredRun): saved is ExperimentRun => !isBrowserRun(saved) &&
    saved.session.id === id && (saved.session.revision ?? 0) === (session.revision ?? 0) &&
    saved.topicId === topicId && (saved.hypothesis ?? "") === (hypothesis ?? "");
  if (existing) return matches(existing) ? existing : null;
  const engine = getExperimentEngine(session.engineId, session.engineVersion);
  if (!isLabPublished(session.engineId)) return null;
  const results = engine?.execute(session.config);
  if (!results) return null;
  const run = await writeOnce<StoredRun>(path, {
    id: runId, session, confirmedAt, completedAt: new Date().toISOString(), results, topicId, ...(hypothesis && { hypothesis }),
  });
  return matches(run) ? run : null;
}

export async function getExperimentRun(id: unknown) {
  const owner = await visitor();
  if (!owner || !isRecordId(id)) return null;
  const run = await readRecord<StoredRun>(recordPath(owner, "runs", id));
  return run && !isBrowserRun(run) ? run : null;
}
export async function getRuntimeRun(id: unknown) {
  const owner = await visitor();
  if (!owner || !isRecordId(id)) return null;
  const run = await readRecord<StoredRun>(recordPath(owner, "runs", id));
  return run && isBrowserRun(run) ? run : null;
}
export async function getRuntimeRounds(selected: RuntimeRun) {
  const owner = await visitor();
  if (!owner) return [];
  const rounds: RuntimeRun[] = [];
  for await (const batch of readRunBatches(owner)) {
    for (const run of batch) if (run && isBrowserRun(run) && run.experimentId === selected.experimentId &&
      run.trial.runtimeVersion === selected.trial.runtimeVersion && run.topicId === selected.topicId) rounds.push(run);
  }
  rounds.sort((a, b) => b.completedAt.localeCompare(a.completedAt) || a.id.localeCompare(b.id));
  const offset = Math.max(0, rounds.findIndex(run => run.id === selected.id) - 11);
  return rounds.slice(offset, offset + 12);
}
export async function saveRuntimeRun(id: string, experimentId: string, topicId: string | undefined, trial: RuntimeTrial, verified?: true) {
  if (!isRecordId(id)) throw new Error("Invalid run ID");
  const owner = await ensureVisitor();
  const run = await writeOnce<StoredRun>(recordPath(owner,"runs",id), {
    format:"runtime-trial-v1", id, experimentId, topicId, trial, ...(verified && { verified }), completedAt:new Date().toISOString(),
  });
  if (!isBrowserRun(run) || run.experimentId !== experimentId || run.topicId !== topicId ||
    !isDeepStrictEqual(run.trial, JSON.parse(JSON.stringify(trial)))) throw new Error("Conflicting run ID");
  await rememberLabRun(run.id, run.id);
  return run;
}

export async function rememberLabRun(id: string, runId: string) {
  const owner = await visitor();
  if (owner) await replaceRecord(recordPath(owner, "workbench-active", "current"), { id, runId });
}

function agentRevisionPath(owner: string, id: string, revision: number) {
  return recordPath(owner, `agent-tasks/${id}`, String(revision));
}

async function latestAgentRevision(owner: string, id: string) {
  let files: string[];
  try { files = await collectionFiles(owner, `agent-tasks/${id}`); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  if (!files.some(name => /^\d+\.json$/.test(name))) return null;
  const revision = files.reduce((latest, name) => /^\d+\.json$/.test(name) ? Math.max(latest, Number(name.slice(0, -5))) : latest, 0);
  return agentRevisionPath(owner, id, revision);
}

export async function getAgentTask(id: unknown): Promise<AgentTask | null> {
  const owner = await visitor();
  if (!owner || !isRecordId(id)) return null;
  const path = await latestAgentRevision(owner, id);
  return path ? readAgentRevision(path, id) : null;
}

export async function agentOperationKey(taskId: string, operationId?: string) {
  const owner = operationId ? await visitor() : null;
  return owner ? `${owner}:${taskId}:${operationId}` : undefined;
}

async function readAgentRevision(path: string, id: string) {
  const task = await readRecord<AgentTask>(path);
  if (task && (task.id !== id || typeof task.goal !== "string" || typeof task.phase !== "string" || !Number.isSafeInteger(task.revision)
    || !Array.isArray(task.pending) || !Array.isArray(task.runs) || !Array.isArray(task.decisions)
    || (task.dialogue && !Array.isArray(task.dialogue.turns)))) throw new Error("Invalid agent record");
  return task;
}

export async function getTutorHistory(): Promise<TutorConversationSummary[]> {
  const owner = await visitor();
  if (!owner) return [];
  const ids = (await collectionFiles(owner, "agent-tasks")).filter(isRecordId);
  const history: TutorConversationSummary[] = [];
  for (let offset = 0; offset < ids.length; offset += 16) {
    const batch = await Promise.all(ids.slice(offset, offset + 16).map(async (id) => {
      const path = await latestAgentRevision(owner, id);
      if (!path) return null;
      const task = await readRecord<AgentTask>(path);
      if (!task?.tutorContext || !task.dialogue) return null;
      return { id, title: task.goal, updatedAt: (await recordStat(path)).mtime.toISOString() };
    }));
    history.push(...batch.filter((entry) => entry !== null));
  }
  return history.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
}

export async function getActiveAgentTask() {
  return getAgentTask((await cookies()).get(agentCookie)?.value);
}

async function rememberAgentTask(task: AgentTask) {
  (await cookies()).set(agentCookie, task.id, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
  return task;
}

export async function createAgentTask(goal: string, reference?: ExperimentSession, run?: ExperimentRun,
  { importPlan = false, tutorContext, researchId, researchSeed }: {
    importPlan?: boolean; tutorContext?: TutorContext; researchId?: string; researchSeed?: number;
  } = {}) {
  const owner = await ensureVisitor();
  const id = researchId ?? randomUUID();
  if (researchId) {
    const existing = await getAgentTask(id);
    if (existing) return tutorContext ? existing : rememberAgentTask(existing);
  }
  const pending = importPlan && reference ? [{ id: randomUUID(), sessionId: randomUUID(), tool: reference.engineId,
    version: reference.engineVersion, config: reference.config }] : [];
  const task = await writeOnce<AgentTask>(agentRevisionPath(owner, id, 0), {
    id, revision: 0, goal, seed: researchSeed ?? randomBytes(4).readUInt32BE(0), phase: pending.length ? "confirm" : "draft",
    plan: [], pending, decisions: [], clarifications: [], requests: 0, steps: 0,
    ...(researchSeed !== undefined && { researchStudio: true as const }),
    runs: run ? [{ id: run.id, sessionId: run.session.id, tool: run.session.engineId, version: run.session.engineVersion,
      config: run.session.config, completedAt: run.completedAt, metrics: experimentEvidence(run.results) }] : [],
    ...(reference && { referenceConfig: { tool: reference.engineId, version: reference.engineVersion, config: reference.config } }),
    ...(tutorContext && { tutorContext }),
  });
  return tutorContext ? task : rememberAgentTask(task);
}

export async function saveAgentTask(current: AgentTask, changes: Partial<Omit<AgentTask, "id" | "revision" | "goal" | "seed">>) {
  const owner = await visitor();
  if (!owner || (await getAgentTask(current.id))?.revision !== current.revision) return null;
  const next = { ...current, ...changes, revision: current.revision + 1, writeId: randomUUID() };
  const saved = await writeOnce(agentRevisionPath(owner, current.id, next.revision), next);
  if (saved.writeId !== next.writeId) return null;
  return !next.tutorContext || next.decisions.some(({ calls }) => calls?.length) ? rememberAgentTask(next) : next;
}

export async function runConfirmedAgentCall(task: AgentTask, callId: string) {
  const current = await getAgentTask(task.id);
  const call = current?.pending.find(({ id }) => id === callId);
  if (!current || current.revision !== task.revision || current.phase !== "running" || !call) return null;
  const owner = await visitor();
  const engine = getExperimentEngine(call.tool, call.version);
  if (!owner || !engine?.validate(call.config) || !isLabPublished(engine.id)) return null;
  const session = await writeOnce<ExperimentSession>(recordPath(owner, "sessions", call.sessionId), {
    id: call.sessionId, question: task.experimentGoal ?? task.goal, engineId: call.tool, engineVersion: call.version,
    config: call.config, source: { type: "agent", taskId: task.id }, createdAt: new Date().toISOString(),
  });
  if (session.source?.type !== "agent" || session.source.taskId !== task.id
    || !await confirmExperimentSession(session.id, 0)) return null;
  return runExperimentSession(session.id, call.id, 0);
}

export async function getDiagnosis(runId: unknown) {
  const owner = await visitor();
  if (!owner || !isRecordId(runId)) return null;
  return readRecord<Diagnosis>(recordPath(owner, "diagnoses", runId));
}

export async function saveDiagnosis(diagnosis: Diagnosis) {
  const owner = await visitor();
  if (!owner || !isRecordId(diagnosis.runId)) return null;
  return writeOnce(recordPath(owner, "diagnoses", diagnosis.runId), diagnosis);
}

async function replaceRecord(path: string, value: object) {
  if (usesRecordDatabase()) {
    const { owner, namespace, key } = recordAddress(path);
    await (await recordDatabase()).replace(owner, namespace, key, value);
    return;
  }
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(value), { flag: "wx", mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function readWorkbenchView(owner: string, id: string) {
  const view = await readRecord<WorkbenchView>(recordPath(owner, "workbench-views", id));
  if (view && (!isWorkbenchFocus(view.focus) || (view.runId !== undefined && !isRecordId(view.runId))
    || (view.evidence !== undefined && (view.focus !== "run" || !view.runId || !parseEvidencePosition(view.evidence)))
    || (view.hypothesis !== undefined && typeof view.hypothesis !== "string")
    || (view.draftQuestion !== undefined && typeof view.draftQuestion !== "string"))) throw new Error("Invalid workbench view");
  return view;
}

export async function getWorkbenchView(id: string | undefined) {
  const owner = await visitor();
  return owner && isRecordId(id) ? readWorkbenchView(owner, id) : null;
}

export async function hasWorkbenchVisitor() {
  return !!await visitor();
}

export async function saveWorkbenchView(id: unknown, view: WorkbenchView) {
  const owner = await visitor();
  if (!owner) return "cookie";
  if (!isRecordId(id)) return "missing";
  const task = await getAgentTask(id);
  const workflow = task ? null : await getExperimentWorkflow(id);
  if (!task && !workflow) return "missing";
  const runId = view.runId;
  const selected = task?.runs.find(({ id }) => id === runId);
  const savedRun = runId && (!task || view.evidence) ? await getExperimentRun(runId) : null;
  if (runId && !(task ? selected : savedRun?.session.id === id)) return "missing";
  if (view.evidence) {
    const position = parseEvidencePosition(view.evidence);
    if (!savedRun || !position || view.focus !== "run") return "missing";
    const data = { id: savedRun.id, sessionId: savedRun.session.id, tool: savedRun.session.engineId,
      version: savedRun.session.engineVersion, config: savedRun.session.config, results: savedRun.results };
    const adapted = adaptEvidenceRun(id, selected ?? { ...data, metrics: {}, completedAt: savedRun.completedAt }, data);
    if (!adapted || !resolveEvidence(adapted, referenceFor(adapted, position))) return "missing";
  }
  await replaceRecord(recordPath(owner, "workbench-views", id), {
    ...view, draftQuestion: task ? undefined : view.draftQuestion,
  });
  await replaceRecord(recordPath(owner, "workbench-active", "current"), { id });
  return "saved";
}

function workbenchHistoryEntry(id: string, task: AgentTask | null, view: WorkbenchView | null,
  updatedAt: string, workflow?: Awaited<ReturnType<typeof getExperimentWorkflow>>, runs: ExperimentRun[] = []): WorkbenchHistoryItem {
  const last = runs.find((run) => run.id === view?.runId) ?? runs.find((run) => (run.session.revision ?? 0) === workflow?.revision);
  const runId = task ? task.runs.find(({ id }) => id === view?.runId)?.id : last?.id;
  const question = task?.goal ?? view?.draftQuestion ?? workflow?.question ?? "";
  const title = task?.dialogue?.focus?.goal || task?.experimentGoal || workflow?.plan?.config.goalLabel || question || "未命名研究";
  return {
    id, title, question, updatedAt, rounds: task?.runs.length ?? runs.length,
    phase: task?.phase ?? (last ? "observe" : workflow?.plan ? "confirm" : "draft"),
    href: agentWorkbenchLink({ agentId: task?.id, sessionId: task ? undefined : id, focus: view?.focus, runId,
      evidence: runId === view?.runId ? view?.evidence : undefined }),
  };
}

export async function getWorkbenchHistory() {
  const owner = await visitor();
  if (!owner) return { items: [], partial: false };
  const [agents, drafts, sessions] = await Promise.all(["agent-tasks", "workflow-drafts", "sessions"].map((name) => collectionFiles(owner, name)));
  const asId = (name: string) => name.endsWith(".json") ? name.slice(0, -5) : "";
  const ids = [...new Set([...agents, ...drafts.map(asId), ...sessions.map(asId)].filter(isRecordId))];
  const legacyRuns = new Map<string, ExperimentRun[]>();
  let partial = false;
  const agentIds = new Set(agents);
  const candidates = new Set(ids.filter((id) => !agentIds.has(id)));
  if (candidates.size) {
    try {
      for await (const runs of readRunBatches(owner)) {
        for (const run of runs) {
          if (!run || isBrowserRun(run) || !candidates.has(run.session?.id) || run.session.source?.type === "agent") continue;
          const list = legacyRuns.get(run.session.id) ?? [];
          list.push(run);
          legacyRuns.set(run.session.id, list);
        }
      }
    } catch { partial = true; }
  }
  const items: WorkbenchHistoryItem[] = [];
  for (let offset = 0; offset < ids.length; offset += 16) {
    const entries = await Promise.all(ids.slice(offset, offset + 16).map(async (id) => {
      try {
        const agentPath = await latestAgentRevision(owner, id);
        const task = agentPath ? await readAgentRevision(agentPath, id) : null;
        if (task?.tutorContext && !task.decisions.some(({ calls }) => calls?.length) && !task.runs.length) return null;
        const workflow = task ? null : await getExperimentWorkflow(id);
        const viewPath = recordPath(owner, "workbench-views", id);
        const view = await readWorkbenchView(owner, id).catch(() => { partial = true; return null; });
        if (!task && !workflow?.isAI && !view) return null;
        if (!task && typeof workflow?.question !== "string") throw new Error("Invalid workflow record");
        const storedPath = draftRecordPath(owner, id, drafts);
        const times = await Promise.all([agentPath ?? storedPath, ...(view ? [viewPath] : [])].map(async (path) => (await recordStat(path)).mtime.toISOString()));
        const runs = (legacyRuns.get(id) ?? []).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
        return workbenchHistoryEntry(id, task, view, [runs[0]?.completedAt ?? "", ...times].sort().at(-1)!, workflow, runs);
      } catch { partial = true; return null; }
    }));
    items.push(...entries.filter((entry) => entry !== null));
  }
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
  return { items, partial };
}

function draftRecordPath(owner: string, id: string, drafts: string[]) {
  return recordPath(owner, drafts.includes(id + ".json") ? "workflow-drafts" : "sessions", id);
}

export async function getWorkbenchResume() {
  const owner = await visitor();
  if (!owner) return { item: null, partial: false };
  let partial = false;
  try {
    const active = await readRecord<{ id: string; runId?: string }>(recordPath(owner, "workbench-active", "current"));
    if (active && !isRecordId(active.id)) throw new Error("Invalid workbench pointer");
    if (active) {
      if (active.runId && isRecordId(active.runId)) {
        const run = await readRecord<StoredRun>(recordPath(owner, "runs", active.runId));
        if (run && (isBrowserRun(run) ? run.id : run.session.id) === active.id) {
          const title = isBrowserRun(run) ? runtimeLabs.find(lab => lab.id === run.experimentId)?.title : run.session.question;
          const item: WorkbenchHistoryItem = { id: active.id, href: "/experiments/runs/" + run.id, title: title ?? "实验记录",
            question: title ?? "", updatedAt: run.completedAt, phase: "observe", rounds: 1 };
          return { item, partial: false };
        }
      }
      const { id } = active;
      const [task, view] = await Promise.all([getAgentTask(id), readWorkbenchView(owner, id)]);
      const workflow = task ? null : await getExperimentWorkflow(id);
      if (view && (task || workflow)) {
        const run = !task && view.runId ? await getExperimentRun(view.runId) : null;
        return { item: workbenchHistoryEntry(id, task, view, "", workflow, run?.session.id === id ? [run] : []), partial: false };
      }
      partial = true;
    }
  } catch { partial = true; }
  const history = await getWorkbenchHistory();
  return { item: history.items[0] ?? null, partial: partial || history.partial };
}

type StoredSnapshot = ExperimentSnapshot & { recordKind: "snapshot" };
type StoredReport = ExperimentReport & { recordKind: "report" };

function withSnapshotQuery(href: string, id: string): string {
  if (!href.startsWith("/experiments/")) return href;
  try {
    const url = new URL(href, "http://algoverse.local");
    url.searchParams.set("snapshot", id);
    return url.pathname + url.search + url.hash;
  } catch {
    return href;
  }
}

export async function saveExperimentSnapshot(snapshot: Omit<ExperimentSnapshot, "id" | "createdAt">): Promise<ExperimentSnapshot> {
  const owner = await ensureVisitor();
  const id = randomUUID();
  const record: StoredSnapshot = {
    ...snapshot,
    id,
    createdAt: new Date().toISOString(),
    restoreHref: withSnapshotQuery(snapshot.restoreHref, id),
    recordKind: "snapshot",
  };
  return writeOnce(recordPath(owner, "quick-starts", record.id), record);
}

export async function getExperimentSnapshot(id: string): Promise<ExperimentSnapshot | null> {
  if (!isRecordId(id)) return null;
  const owner = await visitor();
  if (!owner) return null;
  const raw = await readRecord<StoredSnapshot>(recordPath(owner, "quick-starts", id));
  return raw?.recordKind === "snapshot" ? raw : null;
}

export async function listExperimentSnapshots(spaceFilter?: string): Promise<ExperimentSnapshot[]> {
  const owner = await visitor();
  if (!owner) return [];
  const files = await collectionFiles(owner, "quick-starts");
  const ids = files.map((name) => (name.endsWith(".json") ? name.slice(0, -5) : name)).filter(isRecordId);
  const items: ExperimentSnapshot[] = [];
  for (let offset = 0; offset < ids.length; offset += 16) {
    const batch = await Promise.all(
      ids.slice(offset, offset + 16).map((id) => readRecord<StoredSnapshot>(recordPath(owner, "quick-starts", id)).catch(() => null)),
    );
    for (const item of batch) {
      if (!item || item.recordKind !== "snapshot") continue;
      if (spaceFilter && item.space !== spaceFilter) continue;
      items.push(item);
    }
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveExperimentReport(report: ExperimentReport): Promise<ExperimentReport> {
  const owner = await ensureVisitor();
  const record: StoredReport = { ...report, recordKind: "report" };
  return writeOnce(recordPath(owner, "diagnoses", record.id), record);
}

export async function getExperimentReport(id: string): Promise<ExperimentReport | null> {
  if (!isRecordId(id)) return null;
  const owner = await visitor();
  if (!owner) return null;
  const raw = await readRecord<StoredReport>(recordPath(owner, "diagnoses", id));
  return raw?.recordKind === "report" ? raw : null;
}
