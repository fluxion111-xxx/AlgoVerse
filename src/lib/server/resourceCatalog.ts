import "server-only";
import { Pool } from "pg";
import { getExperimentEngine } from "@/lib/experimentEngines";
import { topicLabHref } from "@/lib/courseRoutes";
import { catalogSubject, chaptersForReading, courseSubjects, courseTopicHref, getLearningCourse, learningCourses, linkedChapterHref, topicsForReading } from "@/lib/learningCatalog";
import type { Attachment, Catalog, Chapter, ChapterBody, ResourceDetail, ResourceKind } from "@/app/knowledge/resources";
import { bookdownCsvReferences } from "@/app/knowledge/bookdownReading.mjs";
import { applyReadingEdition, canAdaptReading, javaAppendixReuse, reviewChapter, teachingReferences } from "@/lib/readingEdition";
import { jupyterBookSectionLinks, markBindPartTitle, textbookHeadingTitle, textbookStructure } from "@/lib/textbookStructure.mjs";

let pool: Pool | undefined;

function chapterAvailable(preview: string, source: string, path: string) {
  return `(${preview} OR ${source} <> '${javaAppendixReuse.source}' OR ${path} NOT LIKE '${javaAppendixReuse.prefix}%')`;
}

function attachmentLicense(source: string, path: string, license: string) {
  return `CASE WHEN ${chapterAvailable("FALSE", source, path)} THEN ${license} ELSE '${javaAppendixReuse.license}' END`;
}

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
  const selection = catalogSubject(subject);
  const needle = query.toLowerCase();
  const courseMatches = needle ? learningCourses.filter(course =>
    [course.title, course.description, ...course.goals].some(field => field.toLowerCase().includes(needle))).map(course => course.id) : [];
  const { rows: [catalog] } = await db.query<Omit<Catalog, "subjects" | "resources"> & { visible_courses: string[];
    resources: (Catalog["resources"][number] & { outline?: Pick<Chapter, "path" | "title">[] })[] }>(
    `WITH visible AS (
      SELECT c.id, c.repository, c.kind, c.revision, c.subjects, lessons.count AS chapter_count,
        CASE WHEN z.title IS NULL THEN c.metadata ELSE c.metadata ||
          jsonb_build_object('title', z.title, 'originalTitle', c.metadata->>'title') END AS metadata
      FROM resources.public_catalog c LEFT JOIN resources.public_chinese_editions z ON z.source_id=c.id
      JOIN LATERAL (
        SELECT count(*)::integer AS count FROM resources.public_chapters
        WHERE source_id=c.id AND ${chapterAvailable("$4", "source_id", "path")}
      ) lessons ON lessons.count > 0
      WHERE ($4 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true') AND c.kind <> 'index'
        AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true'
        AND EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id)
    ), matched AS (
    SELECT id, repository, kind, revision, subjects, metadata - ARRAY['licenseText','imageExceptions','datasets','rightsNotes','licenseEvidence','teachingExtras'] AS metadata,
      chapter_count,
      COALESCE(matches.chapters, '[]'::jsonb) AS matches
    FROM visible c
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(to_jsonb(hit) - 'priority' ORDER BY priority, position) AS chapters FROM (
        SELECT path, COALESCE(ch.chinese_title, ch.title) AS title, position,
          CASE WHEN strpos(lower(ch.title || ' ' || COALESCE(ch.chinese_title, '')), lower($1)) > 0 THEN 0 ELSE 1 END AS priority
        FROM resources.public_chapters ch
        WHERE $1 <> '' AND ch.source_id = c.id AND ${chapterAvailable("$4", "ch.source_id", "ch.path")} AND (
          ch.search_document @@ websearch_to_tsquery('simple', $1)
          OR strpos(lower(ch.title || ' ' || ch.body), lower($1)) > 0
          OR strpos(lower(ch.chinese_title || ' ' || ch.chinese_body), lower($1)) > 0
        )
        ORDER BY priority, position LIMIT 8
      ) hit
    ) matches ON true
    WHERE ($2 = '' OR CASE WHEN $8::text[] IS NULL THEN subjects @> jsonb_build_array(jsonb_build_object('id', $2::text))
      ELSE EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id AND course_id=ANY($8::text[])) END)
      AND ($3 = '' OR kind = $3)
      AND ($7 = '' OR EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id AND course_id=$7))
      AND ($1 = '' OR matches.chapters IS NOT NULL OR strpos(lower(metadata->>'title'), lower($1)) > 0
        OR strpos(lower(metadata->>'originalTitle'), lower($1)) > 0
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(subjects) t WHERE strpos(lower(t->>'title'), lower($1)) > 0))
    ), page_rows AS (
      SELECT m.*, (SELECT cs.position FROM resources.course_sources cs WHERE cs.source_id=m.id AND cs.course_id=$7) AS material_position,
        CASE WHEN m.metadata->>'format'='markbind' THEN (
          SELECT jsonb_agg(jsonb_build_object('path',ch.path,'title',COALESCE(ch.chinese_title,ch.title)) ORDER BY ch.position)
          FROM resources.public_chapters ch WHERE ch.source_id=m.id AND ch.revision=m.revision
            AND ${chapterAvailable("$4", "ch.source_id", "ch.path")}
        ) END AS outline
      FROM matched m ORDER BY material_position NULLS LAST, id LIMIT $5 OFFSET $6
    ), all_kinds AS (
      SELECT kind AS id, count(*)::integer AS count FROM visible GROUP BY kind
    ), course_rows AS (
      SELECT co.id, co.title, co.position, count(*)::integer AS material_count,
        count(*) FILTER (WHERE v.kind='textbook')::integer AS textbook_count,
        (array_agg(v.id ORDER BY cs.position))[1] AS first_source
      FROM resources.courses co JOIN resources.course_sources cs ON cs.course_id=co.id
      JOIN visible v ON v.id=cs.source_id LEFT JOIN matched m ON m.id=v.id
      WHERE ($7 = '' OR co.id=$7)
        AND ($8::text[] IS NULL OR co.id=ANY($8::text[]))
        AND ($2 = '' OR $8::text[] IS NOT NULL OR v.subjects @> jsonb_build_array(jsonb_build_object('id', $2::text)))
        AND ($3 = '' OR v.kind=$3)
      GROUP BY co.id, co.title, co.position
      HAVING bool_or(m.id IS NOT NULL) OR co.id=ANY($9::text[])
    )
    SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(m) - 'material_position' ORDER BY m.material_position NULLS LAST,m.id) FROM page_rows m), '[]'::jsonb) AS resources,
      COALESCE((SELECT jsonb_agg(to_jsonb(k) ORDER BY k.id) FROM all_kinds k), '[]'::jsonb) AS kinds,
      COALESCE((SELECT jsonb_agg(to_jsonb(co) - 'position' ORDER BY co.id=ANY($9::text[]) DESC, co.position) FROM course_rows co), '[]'::jsonb) AS courses,
      ARRAY(SELECT DISTINCT cs.course_id FROM resources.course_sources cs JOIN visible v ON v.id=cs.source_id) AS visible_courses,
      (SELECT COUNT(DISTINCT cs.course_id)::integer FROM resources.course_sources cs JOIN visible v ON v.id=cs.source_id) AS course_total,
      (SELECT count(*)::integer FROM visible WHERE kind='textbook') AS textbook_total,
      (SELECT count(*)::integer FROM matched) AS total,
      (SELECT count(*)::integer FROM visible) AS catalog_total`,
    [query, subject, kind, nonCommercial, size, (page - 1) * size, course, selection?.courses ?? null, courseMatches],
  );
  const { visible_courses, ...result } = catalog;
  const subjects = courseSubjects.map(item => ({ ...item, count: learningCourses.filter(course =>
    course.subject === item.id && visible_courses.includes(course.id)).length })).filter(item => item.count);
  const courses = result.courses.map(course => {
    const program = getLearningCourse(course.id);
    const chapters = program?.sections.flatMap(section => section.chapters) ?? [];
    return { ...course, description: program?.description, chapter_count: chapters.length,
      preview_chapters: chapters.slice(0, 4).map(({ key, title }) => ({ key, title })) };
  });
  const resources = result.resources.map(({ outline, ...resource }) => {
    const { id, revision, metadata } = resource;
    const layout = outline ? teachingOutline(id, revision, metadata.license, metadata.format, outline) : undefined;
    const titles = new Map(layout?.visible.map(item => [item.path, item.title]));
    const matches = new Map<string, { path: string; title: string }>();
    for (const match of resource.matches) {
      const review = reviewChapter(id, revision, metadata.license, match.path);
      if (review?.supplementary) continue;
      const path = layout?.root.get(match.path) ?? review?.mergeInto ?? match.path;
      if (!matches.has(path)) matches.set(path, { path, title: titles.get(path) ?? review?.title ?? textbookHeadingTitle(match.path, match.title) });
    }
    return { ...resource, chapter_count: layout?.visible.length ?? resource.chapter_count, matches: [...matches.values()],
      catalog_subjects: courseSubjects.filter(item =>
        learningCourses.some(program => program.subject === item.id && program.materials.includes(resource.id))) };
  });
  return { ...result, resources, courses, subjects, selectedSubject: selection?.id, page, size };
}

function teachingOutline<T extends Pick<Chapter, "path" | "title">>(source: string, revision: string, license: string,
  format: string | undefined, chapters: T[]) {
  const grouping = textbookStructure(canAdaptReading(license) ? format : undefined, chapters);
  const known = new Set(chapters.map(item => item.path));
  for (const item of chapters) {
    const target = reviewChapter(source, revision, license, item.path)?.mergeInto;
    if (!target || !known.has(target) || item.path === target || grouping.root.has(item.path) || grouping.root.has(target)) continue;
    grouping.root.set(item.path, target);
    grouping.parts.set(target, [...grouping.parts.get(target) ?? [], item.path]);
  }
  const visible = chapters.flatMap(item => {
    const reviewed = reviewChapter(source, revision, license, item.path);
    return grouping.root.has(item.path) || reviewed?.supplementary ? [] : [{ ...item,
      title: reviewed?.title ?? textbookHeadingTitle(item.path, item.title), reader_labels: reviewed?.latexLabels }];
  });
  return { ...grouping, visible };
}

export async function resourceDetails(db: Pool, source: string, chapter: string, nonCommercial: boolean) {
  // Keep the publication pointer and its child records on the same snapshot.
  const { rows: [entry] } = await db.query<ResourceDetail & {
    metadata: ResourceDetail["metadata"] & { teachingExtras?: ReturnType<typeof teachingReferences> };
  }>(
    "SELECT c.id,c.kind,c.repository,c.revision,c.subjects, " +
    "CASE WHEN z.title IS NULL THEN c.metadata ELSE c.metadata || jsonb_build_object('title',z.title,'originalTitle',c.metadata->>'title') END AS metadata, " +
    "(SELECT COALESCE(jsonb_agg(to_jsonb(ch) ORDER BY ch.position), '[]'::jsonb) FROM (" +
    "SELECT path, position, COALESCE(chinese_title,title) AS title, title AS original_title, sha256, c.repository || '/blob/' || c.revision || '/' || path AS source_url, " +
    "CASE WHEN c.metadata->>'format'='d2lbook' THEN substring(body from '(?n)^:label:`([[:alnum:]_.-]+)`') END AS reader_label " +
    "FROM resources.public_chapters WHERE source_id = c.id AND " + chapterAvailable("$3", "source_id", "path") + ") ch) AS chapters, " +
    "(SELECT (to_jsonb(ch) - 'search_document' - 'source_id' - 'revision') || " +
    "jsonb_build_object('source_url', c.repository || '/blob/' || c.revision || '/' || ch.path, 'title', COALESCE(ch.chinese_title,ch.title), 'original_title',ch.title) FROM resources.public_chapters ch " +
    "WHERE ch.source_id = c.id AND ($2 = '' OR ch.path = $2) AND " + chapterAvailable("$3", "ch.source_id", "ch.path") + " " +
      "ORDER BY CASE WHEN $2='' AND (ch.path ~* '^(translations/[^/]+/)?readme\\.(md|rst|html)$' OR " +
      "ch.path ~* '(^|/)(index|toc|summary|contents|preface|foreword|ods|thinkjava2)\\.(md|rst|html|tex|pdf)$') THEN 1 ELSE 0 END,ch.position LIMIT 1) AS chapter, " +
    "(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',co.id,'title',co.title) ORDER BY co.position), '[]'::jsonb) " +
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
    "SELECT path, kind, media_type, " + attachmentLicense("source_id", "path", "license") + " AS license, sha256 FROM resources.public_files WHERE source_id = c.id AND " +
    chapterAvailable("$3", "source_id", "path") + ") f) AS files " +
    "FROM resources.public_catalog c LEFT JOIN resources.public_chinese_editions z ON z.source_id=c.id " +
    "WHERE c.id=COALESCE((SELECT source_id FROM resources.source_aliases WHERE previous=$1),$1) " +
    "AND ($3 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true') AND c.kind<>'index' " +
    "AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true' AND EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id)",
    [source, chapter, nonCommercial],
  );
  if (!entry?.chapter) return null;
  const { id, revision, metadata } = entry;
  const outline = teachingOutline(id, revision, metadata.license, metadata.format, entry.chapters);
  const selected = entry.chapter.path;
  const owner = outline.root.get(selected);
  const fallback = !chapter && !outline.visible.some(item => item.path === selected) ? outline.visible[0]?.path : undefined;
  const target = owner ?? fallback ?? selected;
  const partPaths = outline.parts.get(target) ?? [];
  const needed = [...(target === selected ? [] : [target]), ...partPaths];
  if (needed.length) {
    const { rows } = await db.query<ChapterBody>(
      `SELECT ch.path, COALESCE(ch.chinese_title,ch.title) AS title, ch.title AS original_title,
        $4 || '/blob/' || ch.revision || '/' || ch.path AS source_url, ch.sha256,ch.body,ch.presentation,
        ch.images,ch.structure,ch.chinese_body,ch.chinese_structure,ch.chinese_heading_ids,ch.chinese_processor
      FROM resources.public_chapters ch WHERE ch.source_id=$1 AND ch.revision=$2 AND ch.path=ANY($3::text[])`,
      [id, revision, needed, entry.repository],
    );
    const rowsByPath = new Map(rows.map(row => [row.path, row]));
    const next = rowsByPath.get(target);
    if (target === selected || next) {
      if (next) entry.chapter = next;
      entry.chapter_parts = partPaths.flatMap(path => {
        const part = rowsByPath.get(path);
        if (!part) return [];
        applyReadingEdition(entry, part);
        if (metadata.format === "markbind") part.title = markBindPartTitle(part.path, part.title);
        return [part];
      });
      if (owner) entry.requested_part = selected;
    }
  }
  if (metadata.format === "markbind" && canAdaptReading(metadata.license)) {
    const owners = [entry.chapter.path, ...partPaths];
    const published = metadata.teachingExtras ?? teachingReferences(id, revision, metadata.license);
    const supplements = published.filter(file => owners.includes(file.chapter));
    if (supplements.length) {
      const parts = entry.chapter_parts ?? [];
      entry.chapter_parts = [...parts, ...supplements.map(file => ({
        path: file.path, body: file.body, sha256: file.sha256, title: file.inline ? "原书操作示例" : "拓展资料",
        images: [], inline_template: file.inline,
        source_url: entry.repository + "/blob/" + revision + "/" + file.path,
      }))];
    }
  }
  delete metadata.teachingExtras;
  const visiblePaths = new Set(outline.visible.map(item => item.path));
  if (metadata.format === "jupyterbook" && /\{tableofcontents\}/.test(entry.chapter.body)) {
    const toc = entry.files.find(file => /(?:^|\/)_toc\.ya?ml$/.test(file.path));
    if (toc) {
      const { rows: [file] } = await db.query<{ content: Buffer }>(
        "SELECT content FROM resources.public_files WHERE source_id=$1 AND revision=$2 AND path=$3", [id, revision, toc.path],
      );
      const all = entry.chapters.map(item => ({ ...item, title: reviewChapter(id, revision, metadata.license, item.path)?.title ?? item.title }));
      if (file) {
        const links = jupyterBookSectionLinks(file.content.toString("utf8"), entry.chapter, all).flatMap((item: Chapter) => {
          const notice = reviewChapter(id, revision, metadata.license, item.path)?.notice;
          if (!notice) return [item];
          const replacement = all.find(chapter => chapter.path === notice.path);
          return replacement ? [replacement] : [];
        });
        entry.chapter_contents = [...new Map(links.map(item => [item.path, item])).values()];
      }
    }
  }
  if (metadata.format === "bookdown") {
    const paths = bookdownCsvReferences(entry.chapter.presentation ?? entry.chapter.body);
    if (paths.length) {
      const { rows } = await db.query<{ path: string; content: Buffer }>(
        "SELECT path,content FROM resources.public_files WHERE source_id=$1 AND revision=$2 AND path=ANY($3::text[]) " +
        "AND kind='companion' AND octet_length(content) <= 65536", [id, revision, paths],
      );
      entry.chapter.bookdown_tables = Object.fromEntries(rows.map(file => [file.path, file.content.toString("utf8")]));
    }
  }
  entry.chapter_aliases = Object.fromEntries(entry.chapters.filter(item => !visiblePaths.has(item.path))
    .map(item => [item.path, outline.root.get(item.path) ?? item.path]));
  entry.chapters = outline.visible;
  applyReadingEdition(entry, entry.chapter);
  entry.chapter.title = textbookHeadingTitle(entry.chapter.path, entry.chapter.title);
  if (entry.chapter.original_title) entry.chapter.original_title = textbookHeadingTitle(entry.chapter.path, entry.chapter.original_title);
  if (entry.chapter_parts?.length) {
    entry.chapter.reading_edits = entry.chapter.reading_edits ? entry.chapter.reading_edits + "、小节归并" : "按原书主题归并小节";
  }
  const engineIds = new Set(entry.courses.flatMap(({ id }) =>
    getLearningCourse(id)?.sections.flatMap(({ chapters }) => chapters.flatMap(({ lessons }) =>
      lessons.flatMap(({ topic }) => topic.experiments.map(lab => lab.engineId)))) ?? []));
  entry.experiments = [...engineIds].flatMap(id => {
    const engine = getExperimentEngine(id);
    return engine ? [{ id, title: engine.creator.title, route: engine.route }] : [];
  });
  const readings = [entry.chapter, ...entry.chapter_parts ?? []].map(({ path }) => ({ source: entry.id, path }));
  const topics = [...new Map(readings.flatMap(reading => topicsForReading(reading)).map(item => [item.topic.id, item])).values()];
  entry.lessons = topics.map(item => ({ title: item.topic.title, href: courseTopicHref(item) }));
  entry.studyChapters = [...new Map(readings.flatMap(reading => chaptersForReading(reading)).map(item => [item.key, item])).values()]
    .map(item => ({ title: item.title, href: linkedChapterHref(item) }));
  entry.chapterExperiments = topics.flatMap(({ topic }) => topic.experiments.flatMap(({ engineId }) => {
    const engine = getExperimentEngine(engineId);
    return engine ? [{ id: engineId, title: engine.creator.title, route: topicLabHref(engine.route, topic.id) }] : [];
  }));
  return entry;
}

export async function courseMaterials(db: Pool, course: string, nonCommercial: boolean) {
  const { rows } = await db.query<{ source: string; title: string; kind: ResourceKind; format?: string; revision: string; license: string;
    chapters: Pick<Chapter, "path" | "title" | "original_title">[]; files: Attachment[] }>(
    `SELECT c.id AS source, COALESCE(z.title, c.metadata->>'title') AS title, c.kind, lessons.chapters,
       c.revision, c.metadata->>'format' AS format, c.metadata->>'license' AS license,
       COALESCE((SELECT jsonb_agg(jsonb_build_object('path', f.path, 'kind', f.kind,
       'license', ${attachmentLicense("f.source_id", "f.path", "f.license")}, 'media_type', f.media_type) ORDER BY f.path)
       FROM resources.public_files f WHERE f.source_id=c.id AND f.revision=c.revision AND f.kind IN ('code','companion')
         AND ${chapterAvailable("$2", "f.source_id", "f.path")}), '[]'::jsonb) AS files
     FROM resources.course_sources cs
     JOIN resources.public_catalog c ON c.id=cs.source_id
     LEFT JOIN resources.public_chinese_editions z ON z.source_id=c.id
     JOIN LATERAL (
       SELECT jsonb_agg(jsonb_build_object('path', path, 'title', COALESCE(chinese_title, title), 'original_title', title) ORDER BY position) AS chapters
       FROM resources.public_chapters WHERE source_id=c.id AND length(trim(body))>0 AND ${chapterAvailable("$2", "source_id", "path")}
     ) lessons ON lessons.chapters IS NOT NULL
     WHERE cs.course_id=$1 AND ($2 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true')
       AND c.kind<>'index' AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true'
     ORDER BY cs.position`, [course, nonCommercial],
  );
  return rows.map(({ source, format, revision, license, chapters, ...item }) => ({
    ...item, source, chapters: teachingOutline(source, revision, license, format, chapters).visible,
  }));
}

export async function publishedReadings(db: Pool, readings: readonly { source: string; path: string }[], nonCommercial: boolean) {
  if (!readings.length) return [];
  const { rows } = await db.query<{ source: string; path: string; title: string; book: string; revision: string; license: string }>(
    `SELECT w.source, w.path, COALESCE(ch.chinese_title, ch.title) AS title, COALESCE(z.title, c.metadata->>'title') AS book,
       c.revision, c.metadata->>'license' AS license
     FROM unnest($1::text[], $2::text[]) WITH ORDINALITY w(source, path, position)
     JOIN resources.public_catalog c ON c.id=w.source
     JOIN resources.public_chapters ch ON ch.source_id=w.source AND ch.path=w.path AND ch.revision=c.revision
     LEFT JOIN resources.public_chinese_editions z ON z.source_id=c.id
     WHERE ($3 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true')
       AND ${chapterAvailable("$3", "ch.source_id", "ch.path")}
       AND c.kind<>'index' AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true' AND length(trim(ch.body))>0
       AND EXISTS (SELECT 1 FROM resources.course_sources WHERE source_id=c.id)
     ORDER BY w.position`, [readings.map(item => item.source), readings.map(item => item.path), nonCommercial],
  );
  return rows.map(({ revision, license, ...row }) => ({
    ...row, title: reviewChapter(row.source, revision, license, row.path)?.title ?? row.title,
  }));
}

export async function resourceFile(db: Pool, source: string, path: string, nonCommercial: boolean) {
  const { rows: [file] } = await db.query<{
    content: Buffer; kind: string; media_type: string; sha256: string; license: string;
  }>("SELECT f.content, f.kind, f.media_type, f.sha256, " + attachmentLicense("f.source_id", "f.path", "f.license") + " AS license " +
    "FROM resources.public_files f JOIN resources.public_catalog c ON c.id = f.source_id AND c.revision = f.revision " +
    "WHERE f.source_id=COALESCE((SELECT source_id FROM resources.source_aliases WHERE previous=$1),$1) AND f.path=$2 " +
    "AND ($3 OR c.metadata->>'nonCommercial' IS DISTINCT FROM 'true') AND c.metadata->>'linkOnly' IS DISTINCT FROM 'true' AND " +
    chapterAvailable("$3", "f.source_id", "f.path"),
    [source, path, nonCommercial]);
  return file;
}
