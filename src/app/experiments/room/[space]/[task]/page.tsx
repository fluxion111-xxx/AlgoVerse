import type { CourseTaskSearch } from "../CourseTask";
import { RoomView } from "../RoomView";
import "../room.css";

export const dynamic = "force-dynamic";
export default async function TaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ space: string; task: string }>;
  searchParams: Promise<CourseTaskSearch & { mode?: string }>;
}) {
  return <RoomView {...await params} query={await searchParams} />;
}
