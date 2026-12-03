import { directoryHref, labDirectory } from "@/lib/experimentCatalog";
import { learningCourses } from "@/lib/learningCatalog";

const entries = [
  ...labDirectory.map(({ title, route }) => ({ title, href: route, type: "实验" })),
  ...learningCourses.map(({ title, id }) => ({ title, href: directoryHref({ program: id }), type: "课程实验" })),
].map(item => ({ item, key: item.title.toLowerCase() }));

export function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 160).toLowerCase();
  const items = query ? entries.filter(({ key }) => key.includes(query)).slice(0, 6).map(({ item }) => item) : [];
  return Response.json({ items }, { headers: { "Cache-Control": "public, max-age=60" } });
}
