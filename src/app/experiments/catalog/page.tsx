import { redirect } from "next/navigation";
import { directoryHref, type DirectoryFilter } from "@/lib/experimentCatalog";
export default async function OldCatalog({ searchParams }: {searchParams: Promise<DirectoryFilter>}) {
  const {q, subject, page} = await searchParams;
  redirect(directoryHref({q,subject,page}));
}
