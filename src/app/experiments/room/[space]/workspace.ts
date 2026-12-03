import { cookies } from "next/headers";
import { labDirectory } from "@/lib/experimentCatalog";
import { getLabSpace } from "@/lib/labSpaces";
import { getKnowledgeTopic } from "@/lib/knowledge";
import { courseTopicHref } from "@/lib/learningCatalog";
import { environments, nativeLessons } from "../../professional";
import { getStudioTask } from "@/lib/labTasks";
import { currentLocalUser, localIdentityEnabled } from "@/lib/auth/local";
import { isLiveRoom } from "@/lib/experiments/liveRoom";
import { roomHref } from "../../roomHref";
import type { CourseTaskSearch } from "./CourseTask";
import type { RoomShellProps } from "./RoomShell";
import type { RoomCatalogTask } from "./RoomLibrary";
import { nativeCaseLibrary } from "@/lib/experiments/nativeCaseLibrary";
import { getExperimentEngine } from "@/lib/experimentEngines";
import { labCaseLevel } from "@/lib/experiments/labCaseLevel";
import { englishTasks } from "@/lib/experiments/taskNames";
import { graphicsTrack } from "@/lib/experiments/advancedGraphics";

const casesById = new Map(nativeCaseLibrary.map(item => [item.id, item]));

function caseStatus(space: string, id: string): RoomCatalogTask["status"] {
  if (!nativeLessons[id]) return "pending";
  if (id === "transaction-concurrency") return "limited";
  if (space === "programming") return nativeLessons[id].view === "program" ? "execution" : "replay";
  if (space === "database" || space === "graphics" || id === "git-index-worktree") return "execution";
  if (space === "compiler" || space === "learning" || id === "pathfinding") return "calculation";
  return "simulation";
}

function caseLanguage(space: string, id: string) {
  const language = casesById.get(id)?.language;
  if (language) return language;
  if (space === "database") return "SQL";
  if (space === "compiler" && nativeLessons[id]?.path) return "JavaScript";
  if (space !== "programming" || !nativeLessons[id]) return;
  if (id === "code-lexical-scope") return "JavaScript";
  return "C";
}

export type WorkspaceSearch = CourseTaskSearch & { mode?: string; roomBody?: string; guide?: string };

function describeRoom({
  space,
  task,
  query,
}: {
  space: string;
  task?: string;
  query: WorkspaceSearch;
}, roomTasks?: RoomCatalogTask[]) {
  const room = getLabSpace(space);
  const environment = environments[space];
  if (!room || !environment) return;
  const tasks = labDirectory.filter((lab) => lab.space === space);
  const hasNativeEnvironment = Boolean(environment.path || space === "database");
  const selected = tasks.find(
    (lab) => lab.id === (task ?? environment.defaultTask ?? tasks[0]?.id),
  );
  if (!selected) return;
  // Older knowledge bookmarks used topics from the archived engines. Resolve those
  // bookmarks to the current exercise without advertising a mismatched subject.
  const bookmarkedTopics: Record<string, string[]> = {
    "transaction-concurrency": ["snapshot-write-skew", "mvcc-row-versions"],
    "hash-collisions": ["open-addressing"],
  };
  if (query.topic !== undefined && !selected.topics.some(({ topic }) => topic.id === query.topic)
      && !bookmarkedTopics[selected.id]?.includes(query.topic)) return;
  const lesson = nativeLessons[selected.id];
  const professionalRoom = space !== "programming" && isLiveRoom(space);
  const catalogCase = casesById.get(selected.id);
  const nativeOnly = Boolean(catalogCase) && !getExperimentEngine(selected.id);
  const archived = Boolean(query.runId || query.sessionId || query.proposal || query.research);
  if (nativeOnly && archived) return;
  const legacy = (!nativeOnly && !professionalRoom && query.mode === "legacy") || archived;
  const notebook = space === "programming" && !task && query.mode === "notebook" && !legacy;
  const practiceRequested = query.mode === "explore" || (query.mode === undefined && space === "programming");
  const free = notebook || (practiceRequested && !task && hasNativeEnvironment && !legacy);
  const graphicsPractice = space === "graphics" && free;
  const freePath = notebook ? "notebook-lab/lab/index.html?path=recursion.ipynb"
    : free && space === "networks" ? "networks/index.html" : environment.path;
  const native = !legacy && (free || !!lesson || professionalRoom);
  const context = free ? undefined : selected;
  const entry =
    context?.topics.find((e) => e.topic.id === query.topic) ??
    context?.topics[0] ??
    getKnowledgeTopic(environment.topic);
  const taskHref = roomHref(space, selected.id, context ? entry?.topic.id : undefined);
  const bPlusTree = !legacy && !free && space === "database" && selected.id === "b-plus-tree";
  const showTree = bPlusTree && query.mode === "tree";
  const treeHref = bPlusTree ? showTree ? taskHref : `${taskHref}${taskHref.includes("?") ? "&" : "?"}mode=tree` : undefined;
  const legacyHref = `${taskHref}${taskHref.includes("?") ? "&" : "?"}mode=legacy`;
  const guide = context && getStudioTask(context.id);
  const descriptor: Omit<RoomShellProps, "initialLanguage" | "databaseOwner"> = {
    room: space,
    name: room.name,
    kind: legacy ? "archive" : showTree ? "tree" : notebook ? "notebook" : free ? "free" : "course",
    selectedTask: context?.id,
    task: legacy ? selected.id : undefined,
    topic: entry?.topic.id,
    path: native && !graphicsPractice && !(space === "programming" && free && !notebook) ? showTree ? "structures/index.html?algorithm=Tree.BPlusTree" : free || !lesson ? freePath : lesson.path : undefined,
    nativeName: notebook ? "JupyterLite · Python" : graphicsPractice ? "Three.js · WebGL2" : (!free && lesson?.title) || environment.name,
    native,
    caseView: graphicsPractice ? "render-advanced" : native && !free ? lesson?.view : undefined,
    openGuideOnMount: query.guide === "1",
    sql: !free ? lesson?.sql : undefined,
    databaseSupplement: treeHref ? { href: treeHref, tree: !showTree } : undefined,
    lesson: context && { id: context.id, title: context.title, description: context.description, englishDescription: catalogCase?.englishDescription, stepsEn: catalogCase?.stepsEn, steps: lesson?.steps ?? guide?.steps,
      limited: professionalRoom && (!lesson || context.id === "transaction-concurrency"), reference: catalogCase?.reference },
    exploreHref: hasNativeEnvironment ? roomHref(space) + "?mode=explore" : undefined,
    guidedHref: free || legacy ? taskHref : undefined,
    legacyHref: !legacy && !native ? legacyHref : undefined,
    reading: !legacy && entry ? courseTopicHref(entry) : undefined,
    tasks: roomTasks ?? tasks.map((t) => ({ id: t.id, title: t.title, englishTitle: englishTasks[t.id] ?? casesById.get(t.id)?.english, href: t.route, description: t.description, englishDescription: t.englishDescription,
      topics: t.topics.map(({ topic }) => ({ id: topic.id, title: topic.title, difficulty: topic.teaching?.difficulty ?? topic.difficulty })),
      language: caseLanguage(space, t.id), status: caseStatus(space, t.id),
      level: labCaseLevel(space, t.id, t.topics[0]?.topic.teaching?.difficulty ?? t.topics[0]?.topic.difficulty),
      track: space === "graphics" ? graphicsTrack(t.id) : undefined })),
  };
  return { descriptor, task: selected.id, legacy };
}

export async function getRoomWorkspace(params: Parameters<typeof describeRoom>[0]) {
  const workspace = describeRoom(params);
  if (!workspace) return;
  const [jar, account] = await Promise.all([
    cookies(),
    params.space === "database" && !workspace.legacy && localIdentityEnabled() ? currentLocalUser().catch(() => null) : null,
  ]);
  const descriptor: RoomShellProps = {
    ...workspace.descriptor,
    initialLanguage: jar.get("av-room-language")?.value === "en" ? "en" : "zh",
    databaseOwner: account?.id,
  };
  return { ...workspace, descriptor };
}

export type RoomShortcut = Omit<RoomShellProps, "initialLanguage" | "databaseOwner" | "room" | "name" | "tasks" | "exploreHref">;

// Include the public course and practice links in the room already being loaded.
// Other topics, archives and other rooms still go through the server.
export function getRoomShortcuts(initial: RoomShellProps) {
  if (initial.kind === "archive") return undefined;
  const { room: space, tasks, exploreHref } = initial;
  const result: Record<string, RoomShortcut> = {};
  function add(href: string, task?: string, mode?: string) {
    const workspace = describeRoom({ space, task, query: { mode } }, tasks);
    if (!workspace || workspace.legacy) return;
    const { room, name, tasks: _tasks, exploreHref, ...rest } = workspace.descriptor;
    result[href] = rest;
    if (task && !mode && rest.topic) {
      // The course return link includes the same default topic as the plain case URL.
      result[roomHref(space, task, rest.topic)] = rest;
      if (rest.databaseSupplement?.tree) add(rest.databaseSupplement.href, task, "tree");
    }
  }
  add(roomHref(space));
  if (exploreHref) add(exploreHref, undefined, "explore");
  if (space === "programming") add(roomHref(space) + "?mode=notebook", undefined, "notebook");
  for (const task of tasks) add(task.href, task.id);
  return result;
}
