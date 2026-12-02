import Link from "next/link";
import { notFound } from "next/navigation";
import { labDirectory } from "@/lib/experimentCatalog";
import { getLabSpace } from "@/lib/labSpaces";
import Workbench from "../../lab/[id]/page";
import { roomHref } from "../../roomHref";
import "./room.css";

export const dynamic = "force-dynamic";
type RoomParams = { space: string };
export async function generateMetadata({ params }: { params: Promise<RoomParams> }) {
  const space = getLabSpace((await params).space);
  return { title: space ? space.name + "实验室｜智算万象" : "实验室｜智算万象" };
}

export default async function Room({
  params,
  searchParams,
}: {
  params: Promise<RoomParams>;
  searchParams: Promise<{ task?: string; topic?: string }>;
}) {
  const space = getLabSpace((await params).space);
  if (!space) notFound();
  const tasks = labDirectory.filter((lab) => lab.space === space.id);
  const { task: requested, topic } = await searchParams;
  const task = requested === undefined ? tasks[0] : tasks.find((lab) => lab.id === requested);
  if (!task) notFound();
  return (
    <div className="experiment-room">
      <nav className="room-tools" aria-label="实验室任务">
        <strong>{space.name}实验室</strong>
        <details key={task.id}>
          <summary>切换任务 · {tasks.length}</summary>
          <div>
            {tasks.map((item) => (
              <Link
                key={item.id}
                href={roomHref(space.id, item.id)}
                aria-current={item.id === task.id ? "page" : undefined}
              >
                {item.title}
              </Link>
            ))}
          </div>
        </details>
      </nav>
      <Workbench
        key={task.id}
        params={Promise.resolve({ id: task.id })}
        searchParams={Promise.resolve({ topic })}
      />
    </div>
  );
}
