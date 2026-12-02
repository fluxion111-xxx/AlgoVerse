import { notFound } from "next/navigation";
import { CourseTask } from "./CourseTask";
import { RoomWorkspaces } from "./RoomWorkspaces";
import { getRoomWorkspace, type WorkspaceSearch } from "./workspace";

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
  const body = workspace.legacy ? <CourseTask id={workspace.task} query={query} /> : null;
  if (query.roomBody === "1" && workspace.legacy) return body;
  return <RoomWorkspaces initial={workspace.descriptor}>{body}</RoomWorkspaces>;
}
