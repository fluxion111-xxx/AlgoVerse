import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { labDirectory } from "@/lib/experimentCatalog";
import { getLabSpace } from "@/lib/labSpaces";
import { getKnowledgeTopic } from "@/lib/knowledge";
import { courseTopicHref } from "@/lib/learningCatalog";
import { environments } from "../../professional";
import { roomHref } from "../../roomHref";
import { CourseTask, type CourseTaskSearch } from "./CourseTask";
import { RoomShell } from "./RoomShell";

export async function RoomView({
  space,
  task,
  query,
}: {
  space: string;
  task?: string;
  query: CourseTaskSearch & { mode?: string };
}) {
  const room = getLabSpace(space);
  const environment = environments[space];
  if (!room || !environment) notFound();
  const tasks = labDirectory.filter((lab) => lab.space === space);
  const hasNativeEnvironment = Boolean(environment.path || space === "database");
  const exploring = query.mode === "explore" && hasNativeEnvironment;
  const selected = tasks.find(
    (lab) => lab.id === (task ?? environment.defaultTask ?? tasks[0]?.id),
  );
  if ((!exploring || task) && !selected) notFound();
  const active = exploring ? undefined : selected;
  const context = exploring && !task ? undefined : selected;
  const entry =
    context?.topics.find((e) => e.topic.id === query.topic) ??
    context?.topics[0] ??
    getKnowledgeTopic(environment.topic);
  const taskHref = selected && roomHref(space, selected.id, entry?.topic.id);
  const initialLanguage =
    (await cookies()).get("av-room-language")?.value === "en" ? "en" : "zh";
  return (
    <RoomShell
      key={`${selected?.id ?? space}-${exploring ? "native" : "guided"}`}
      room={space}
      name={room.name}
      selectedTask={context?.id}
      task={active?.id}
      topic={entry?.topic.id}
      path={exploring ? environment.path : undefined}
      nativeName={environment.name}
      exploreHref={
        !exploring && hasNativeEnvironment && taskHref
          ? `${taskHref}${taskHref.includes("?") ? "&" : "?"}mode=explore`
          : undefined
      }
      guidedHref={exploring && task ? taskHref : undefined}
      reading={exploring && entry ? courseTopicHref(entry) : undefined}
      initialLanguage={initialLanguage}
      tasks={tasks.map((t) => ({ id: t.id, title: t.title, href: t.route }))}
    >
      {active && <CourseTask id={active.id} query={query} />}
    </RoomShell>
  );
}
