import { getLearningProgress } from "@/lib/server/experimentRecords";
import { businessPostgresEnabled } from "@/lib/server/businessDatabase";
import { businessResponseHeaders as headers } from "@/lib/server/businessRequest";
export async function GET() {
  if (!businessPostgresEnabled()) return Response.json({ error: "业务数据库尚未开启" }, { status: 409, headers });
  try {
    const progress = await getLearningProgress();
    return Response.json({ ...progress, readTopics: [...progress.readTopics] }, { headers });
  } catch { return Response.json({ error: "进度读取失败" }, { status: 503, headers }); }
}
