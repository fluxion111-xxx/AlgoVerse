import { notFound } from "next/navigation";
import { RoomWorkspaces } from "./RoomWorkspaces";
import { getRoomShortcuts, getRoomWorkspace, type WorkspaceSearch } from "./workspace";

export async function RoomView({
  space,
  task,
  query,
}: {
  space: string;
  task?: string;
  query: WorkspaceSearch;
}) {
  const workspace = await getRoomWorkspace({ space, task, query });
  if (!workspace) notFound();
  const CourseTask = workspace.legacy ? (await import("./CourseTask")).CourseTask : null;
  const body = CourseTask ? <CourseTask id={workspace.task} query={query} /> : null;
  if (query.roomBody === "1" && workspace.legacy) return body;
  return <RoomWorkspaces initial={workspace.descriptor} shortcuts={getRoomShortcuts(workspace.descriptor)}>{body}</RoomWorkspaces>;
}
