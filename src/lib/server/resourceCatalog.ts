import "server-only";
import { Pool } from "pg";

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

export async function searchResources(db: Pool, { query, subject, kind, nonCommercial }: {
  query: string; subject: string; kind: string; nonCommercial: boolean;
}) {
  const { rows: [catalog] } = await db.query(
    `WITH visible AS (
      SELECT * FROM resources.public_catalog
      WHERE $4 OR metadata->>'nonCommercial' IS DISTINCT FROM 'true'
    ), matched AS (
    SELECT id, repository, kind, revision, subjects, metadata - 'licenseText' AS metadata,
      (SELECT count(*)::integer FROM resources.public_chapters ch WHERE ch.source_id = c.id) AS chapter_count,
      COALESCE(matches.chapters, '[]'::jsonb) AS matches
    FROM visible c
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(to_jsonb(hit) - 'priority' ORDER BY priority, position) AS chapters FROM (
        SELECT path, title, position, CASE WHEN strpos(lower(ch.title), lower($1)) > 0 THEN 0 ELSE 1 END AS priority
        FROM resources.public_chapters ch
        WHERE $1 <> '' AND ch.source_id = c.id AND (
          ch.search_document @@ websearch_to_tsquery('simple', $1)
          OR strpos(lower(ch.title || ' ' || ch.body), lower($1)) > 0
        )
        ORDER BY priority, position LIMIT 8
      ) hit
    ) matches ON true
    WHERE ($2 = '' OR subjects @> jsonb_build_array(jsonb_build_object('id', $2::text)))
      AND ($3 = '' OR kind = $3)
      AND ($1 = '' OR matches.chapters IS NOT NULL OR strpos(lower(metadata->>'title'), lower($1)) > 0
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(subjects) t WHERE strpos(lower(t->>'title'), lower($1)) > 0))
    ORDER BY id LIMIT 100
    ), all_subjects AS (
      SELECT DISTINCT t->>'id' AS id, t->>'title' AS title
      FROM visible, LATERAL jsonb_array_elements(subjects) t
    )
    SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.id) FROM matched m), '[]'::jsonb) AS resources,
      COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.title, s.id) FROM all_subjects s), '[]'::jsonb) AS subjects`,
    [query, subject, kind, nonCommercial],
  );
  return catalog;
}

export async function resourceDetails(db: Pool, source: string, chapter: string, nonCommercial: boolean) {
  // Keep the publication pointer and its child records on the same snapshot.
  const { rows: [entry] } = await db.query(
    "SELECT c.*, " +
    "(SELECT COALESCE(jsonb_agg(to_jsonb(ch) ORDER BY ch.position), '[]'::jsonb) FROM (" +
    "SELECT path, position, title, sha256, c.repository || '/blob/' || c.revision || '/' || path AS source_url " +
    "FROM resources.public_chapters WHERE source_id = c.id) ch) AS chapters, " +
    "(SELECT (to_jsonb(ch) - 'search_document' - 'source_id' - 'revision') || " +
    "jsonb_build_object('source_url', c.repository || '/blob/' || c.revision || '/' || ch.path) FROM resources.public_chapters ch " +
    "WHERE ch.source_id = c.id AND ch.path = $2) AS chapter, " +
    "(SELECT COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.path), '[]'::jsonb) FROM (" +
    "SELECT path, kind, media_type, license, sha256 FROM resources.public_files WHERE source_id = c.id) f) AS files " +
    "FROM resources.public_catalog c WHERE id = $1 AND ($3 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true')",
    [source, chapter, nonCommercial],
  );
  if (!entry || (chapter && !entry.chapter)) return null;
  return entry;
}

export async function resourceFile(db: Pool, source: string, path: string, nonCommercial: boolean) {
  const { rows: [file] } = await db.query<{
    content: Buffer; kind: string; media_type: string; sha256: string; license: string;
  }>("SELECT f.content, f.kind, f.media_type, f.sha256, f.license " +
    "FROM resources.public_files f JOIN resources.public_catalog c ON c.id = f.source_id AND c.revision = f.revision " +
    "WHERE f.source_id = $1 AND f.path = $2 AND ($3 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true')",
    [source, path, nonCommercial]);
  return file;
}
