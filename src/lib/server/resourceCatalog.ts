import { courseReadings } from "@/lib/courseReadings";
import { knowledgeEntries, knowledgeTopicRoute } from "@/lib/knowledge";
import "server-only";
import { Pool } from "pg";
import { getExperimentEngine } from "@/lib/experimentEngines";

let pool: Pool | undefined;

export function resourcePool() {
  if (pool) return pool;
  const configured = process.env.ALGOVERSE_RESOURCE_READ_URL;
  if (!configured) return null;
  const url = new URL(configured);
  if (!["postgres:", "postgresql:"].includes(url.protocol) ||
    url.pathname !== "/algoverse_resources" || url.username !== "algoverse_resources_reader") {
    throw new Error("Invalid resource database configuration");
  }
  pool = new Pool({ connectionString: configured, max: 4, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  pool.on("error", () => { console.error("RESOURCE_DATABASE_POOL_ERROR"); });
  return pool;
}

export async function searchResources(db: Pool, { query, subject, kind, course, nonCommercial, page, size }: {
  query: string; subject: string; kind: string; course: string; nonCommercial: boolean; page: number; size: number;
}) {
  const { rows: [catalog] } = await db.query(
    `WITH visible AS (
      SELECT c.id, c.repository, c.kind, c.revision, c.subjects, lessons.count AS chapter_count,
        CASE WHEN z.title IS NULL THEN c.metadata ELSE c.metadata ||
          jsonb_build_object('title', z.title, 'originalTitle', c.metadata->>'title') END AS metadata
      FROM resources.public_catalog c LEFT JOIN resources.public_chinese_editions z ON z.source_id=c.id
      JOIN LATERAL (
        SELECT count(*)::integer AS count FROM resources.public_chapters WHERE source_id=c.id
      ) lessons ON lessons.count > 0
      WHERE ($4 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true') AND c.kind <> 'index'
        AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true'
        AND EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id)
    ), matched AS (
    SELECT id, repository, kind, revision, subjects, metadata - ARRAY['licenseText','imageExceptions','datasets','rightsNotes','licenseEvidence'] AS metadata,
      chapter_count,
      COALESCE(matches.chapters, '[]'::jsonb) AS matches
    FROM visible c
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(to_jsonb(hit) - 'priority' ORDER BY priority, position) AS chapters FROM (
        SELECT path, COALESCE(ch.chinese_title, ch.title) AS title, position,
          CASE WHEN strpos(lower(ch.title || ' ' || COALESCE(ch.chinese_title, '')), lower($1)) > 0 THEN 0 ELSE 1 END AS priority
        FROM resources.public_chapters ch
        WHERE $1 <> '' AND ch.source_id = c.id AND (
          ch.search_document @@ websearch_to_tsquery('simple', $1)
          OR strpos(lower(ch.title || ' ' || ch.body), lower($1)) > 0
          OR strpos(lower(ch.chinese_title || ' ' || ch.chinese_body), lower($1)) > 0
        )
        ORDER BY priority, position LIMIT 8
      ) hit
    ) matches ON true
    WHERE ($2 = '' OR subjects @> jsonb_build_array(jsonb_build_object('id', $2::text)))
      AND ($3 = '' OR kind = $3)
      AND ($7 = '' OR EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id AND course_id=$7))
      AND ($1 = '' OR matches.chapters IS NOT NULL OR strpos(lower(metadata->>'title'), lower($1)) > 0
        OR strpos(lower(metadata->>'originalTitle'), lower($1)) > 0
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(subjects) t WHERE strpos(lower(t->>'title'), lower($1)) > 0))
    ), page_rows AS (
      SELECT m.*, (SELECT cs.position FROM resources.course_sources cs WHERE cs.source_id=m.id AND cs.course_id=$7) AS material_position
      FROM matched m ORDER BY material_position NULLS LAST, id LIMIT $5 OFFSET $6
    ), all_subjects AS (
      SELECT t->>'id' AS id, t->>'title' AS title, count(*)::integer AS count
      FROM visible, LATERAL jsonb_array_elements(subjects) t
      GROUP BY t->>'id', t->>'title'
    ), all_kinds AS (
      SELECT kind AS id, count(*)::integer AS count FROM visible GROUP BY kind
    ), course_rows AS (
      SELECT co.id, co.title, co.position, count(*)::integer AS material_count,
        count(*) FILTER (WHERE m.kind='textbook')::integer AS textbook_count,
        (array_agg(m.id ORDER BY cs.position))[1] AS first_source
      FROM resources.courses co JOIN resources.course_sources cs ON cs.course_id=co.id
      JOIN matched m ON m.id=cs.source_id GROUP BY co.id, co.title, co.position
    )
    SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(m) - 'material_position' ORDER BY m.material_position NULLS LAST,m.id) FROM page_rows m), '[]'::jsonb) AS resources,
      COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.title, s.id) FROM all_subjects s), '[]'::jsonb) AS subjects,
      COALESCE((SELECT jsonb_agg(to_jsonb(k) ORDER BY k.id) FROM all_kinds k), '[]'::jsonb) AS kinds,
      COALESCE((SELECT jsonb_agg(to_jsonb(co) - 'position' ORDER BY co.position) FROM course_rows co), '[]'::jsonb) AS courses,
      (SELECT COUNT(DISTINCT cs.course_id)::integer FROM resources.course_sources cs JOIN visible v ON v.id=cs.source_id) AS course_total,
      (SELECT count(*)::integer FROM visible WHERE kind='textbook') AS textbook_total,
      (SELECT count(*)::integer FROM matched) AS total,
      (SELECT count(*)::integer FROM visible) AS catalog_total`,
    [query, subject, kind, nonCommercial, size, (page - 1) * size, course],
  );
  return { ...catalog, page, size };
}

export async function resourceDetails(db: Pool, source: string, chapter: string, nonCommercial: boolean) {
  // Keep the publication pointer and its child records on the same snapshot.
  const { rows: [entry] } = await db.query(
    "SELECT c.id,c.kind,c.repository,c.revision,c.subjects, " +
    "CASE WHEN z.title IS NULL THEN c.metadata ELSE c.metadata || jsonb_build_object('title',z.title,'originalTitle',c.metadata->>'title') END AS metadata, " +
    "(SELECT COALESCE(jsonb_agg(to_jsonb(ch) ORDER BY ch.position), '[]'::jsonb) FROM (" +
    "SELECT path, position, COALESCE(chinese_title,title) AS title, title AS original_title, sha256, c.repository || '/blob/' || c.revision || '/' || path AS source_url " +
    "FROM resources.public_chapters WHERE source_id = c.id) ch) AS chapters, " +
    "(SELECT (to_jsonb(ch) - 'search_document' - 'source_id' - 'revision') || " +
    "jsonb_build_object('source_url', c.repository || '/blob/' || c.revision || '/' || ch.path, 'title', COALESCE(ch.chinese_title,ch.title), 'original_title',ch.title) FROM resources.public_chapters ch " +
    "WHERE ch.source_id = c.id AND ($2 = '' OR ch.path = $2) " +
      "ORDER BY CASE WHEN $2='' AND ch.path ~* '(^|/)(readme|index|toc|summary|contents|preface|foreword|ods|thinkjava2)\\.(md|rst|html|tex|pdf)$' THEN 1 ELSE 0 END,ch.position LIMIT 1) AS chapter, " +
    "(SELECT COALESCE(jsonb_agg(to_jsonb(co) ORDER BY co.position), '[]'::jsonb) " +
      "FROM resources.courses co JOIN resources.course_sources cs ON cs.course_id=co.id WHERE cs.source_id=c.id) AS courses, " +
    "(SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.id), '[]'::jsonb) FROM (" +
      "SELECT DISTINCT other.id, other.kind, COALESCE(translated.title,other.metadata->>'title') AS title FROM resources.course_sources cs " +
      "JOIN resources.course_sources related USING (course_id) JOIN resources.public_catalog other ON other.id=related.source_id " +
      "LEFT JOIN resources.public_chinese_editions translated ON translated.source_id=other.id " +
      "WHERE cs.source_id=c.id AND other.id<>c.id AND other.kind<>'index' " +
      "AND other.metadata->>'linkOnly' IS DISTINCT FROM 'true' " +
      "AND ($3 OR other.metadata->>'nonCommercial' IS DISTINCT FROM 'true') " +
      "AND EXISTS (SELECT 1 FROM resources.public_chapters WHERE source_id=other.id)) s) AS related, " +
    "(SELECT COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.path), '[]'::jsonb) FROM (" +
    "SELECT path, kind, media_type, license, sha256 FROM resources.public_files WHERE source_id = c.id) f) AS files " +
    "FROM resources.public_catalog c LEFT JOIN resources.public_chinese_editions z ON z.source_id=c.id " +
    "WHERE c.id=COALESCE((SELECT source_id FROM resources.source_aliases WHERE previous=$1),$1) " +
    "AND ($3 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true') AND c.kind<>'index' " +
    "AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true' AND EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id)",
    [source, chapter, nonCommercial],
  );
  if (!entry?.chapter) return null;
  const engineIds = new Set<string>(entry.courses.flatMap(({ engines }: { engines: string[] }) => engines));
  entry.experiments = [...engineIds].flatMap(id => {
    const engine = getExperimentEngine(id);
    return engine ? [{ id, title: engine.creator.title, route: engine.route }] : [];
  });
  const units = new Set(courseReadings.filter(item => item.source === entry.id && item.path === entry.chapter.path)
    .map(item => item.unit));
  const topics = knowledgeEntries.filter(item => units.has([item.domain.id, item.course.id, item.chapter.id].join("/")));
  const linked = topics.filter(item => item.topic.experiments.length);
  entry.lessons = [...linked, ...topics.filter(item => !item.topic.experiments.length)].slice(0, 6).map(item => ({
    title: item.topic.title, href: knowledgeTopicRoute(item),
  }));
  const exact = new Map<string, { id: string; title: string; route: string }>();
  for (const item of linked) {
    for (const lab of item.topic.experiments) {
      const engine = getExperimentEngine(lab.engineId);
      if (engine && !exact.has(engine.id)) exact.set(engine.id, { id: engine.id, title: engine.creator.title,
        route: engine.route + "?" + new URLSearchParams({ topic: item.topic.id }) + "#knowledge-lab" });
    }
  }
  entry.chapterExperiments = [...exact.values()];
  return entry;
}

export async function resourceFile(db: Pool, source: string, path: string, nonCommercial: boolean) {
  const { rows: [file] } = await db.query<{
    content: Buffer; kind: string; media_type: string; sha256: string; license: string;
  }>("SELECT f.content, f.kind, f.media_type, f.sha256, f.license " +
    "FROM resources.public_files f JOIN resources.public_catalog c ON c.id = f.source_id AND c.revision = f.revision " +
    "WHERE f.source_id=COALESCE((SELECT source_id FROM resources.source_aliases WHERE previous=$1),$1) AND f.path=$2 " +
    "AND ($3 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true') AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true'",
    [source, path, nonCommercial]);
  return file;
}
