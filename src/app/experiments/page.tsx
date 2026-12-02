import { redirect } from "next/navigation";
import { labDirectory, findLabs, type DirectoryFilter } from "@/lib/experimentCatalog";
import { labSpaces } from "@/lib/labSpaces";
import { DepthGallery } from "./DepthGallery";
import { roomHref } from "./roomHref";

export const metadata = { title: "实验中心｜智算万象" };

export default async function ExperimentsEntrance({
  searchParams,
}: {
  searchParams: Promise<DirectoryFilter>;
}) {
  const raw = await searchParams;
  const filter: DirectoryFilter = {};
  for (const key of ["q", "space", "program", "subject", "unit"] as const) {
    if (typeof raw[key] === "string" && raw[key]) filter[key] = raw[key].slice(0, 160);
  }
  const matches = findLabs(filter);
  const scoped = Object.keys(filter).length > 0;
  const available = matches.length ? matches : labDirectory;
  const rooms = labSpaces.flatMap((space) => {
    const first = available.find((lab) => lab.space === space.id);
    return first
      ? [
          {
            ...space,
            href: roomHref(
              space.id,
              scoped && matches.length ? first.id : undefined,
              scoped && matches.length ? first.topics[0]?.topic.id : undefined,
            ),
          },
        ]
      : [];
  });
  // Existing space and course bookmarks can land directly at a matching workbench.
  if (rooms.length === 1 && scoped && matches.length) redirect(rooms[0].href);
  return <DepthGallery rooms={rooms} emptyFilter={scoped && !matches.length} />;
}
