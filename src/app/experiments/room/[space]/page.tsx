import { redirect } from "next/navigation";
import { getLabSpace } from "@/lib/labSpaces";
import { roomHref } from "../../roomHref";
import type { CourseTaskSearch } from "./CourseTask";
import { RoomView } from "./RoomView";
import "./room.css";

export const dynamic = "force-dynamic";
type Params = Promise<{ space: string }>;
export async function generateMetadata({ params }: { params: Params }) {
  return {
    title: (getLabSpace((await params).space)?.name ?? "") + "实验室｜智算万象",
  };
}
export default async function Room({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<CourseTaskSearch & { task?: string; mode?: string }>;
}) {
  const { space } = await params;
  const query = await searchParams;
  if (typeof query.task === "string")
    redirect(roomHref(space, query.task, query.topic));
  return <RoomView space={space} query={query} />;
}
