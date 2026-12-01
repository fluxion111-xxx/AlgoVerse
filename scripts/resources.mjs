import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { prepareResource, sha256 } from "./resource-source.mjs";
import { renderPublishedChapters } from "./resource-presentations.mjs";
import { exportChineseInput, importChineseOutput } from "./resource-localizations.mjs";
import { textbookStructure } from "../src/lib/textbookStructure.mjs";

const root = new URL("../", import.meta.url);
const configDirectory = new URL(".algoverse-dev/resources/", root);
const settingsFile = new URL("settings.json", configDirectory);
const integration = new URL("integration/resources/", root);
const manifest = JSON.parse(await readFile(new URL("sources.json", integration), "utf8"));
const database = "algoverse_resources";
const administrator = "algoverse_resources_admin";
const reader = "algoverse_resources_reader";
const revisionPattern = /^[a-f0-9]{40}$/;
const image = "docker.io/library/postgres@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73";

async function settings() {
  const value = JSON.parse(await readFile(settingsFile, "utf8"));
  if (![value.adminPassword, value.readerPassword].every(secret => /^[a-f0-9]{64}$/.test(secret))) {
    throw new Error("Invalid isolated resource credentials");
  }
  return value;
}

async function startDatabase() {
  const docker = (args, env = process.env) => execFileSync("docker", args, { env, windowsHide: true, encoding: "utf8" });
  docker(["image", "inspect", "--format", "{{.Id}}", image]);
  let value;
  try {
    value = await settings();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const volumes = docker(["volume", "ls", "--format", "{{.Name}}"]).split(/\r?\n/);
    if (volumes.includes("algoverse-resources_resource-data")) throw new Error("Restore existing resource credentials");
    await mkdir(configDirectory, { recursive: true, mode: 0o700 });
    if (process.platform === "win32") {
      const sid = execFileSync("whoami.exe", ["/user", "/fo", "csv", "/nh"], { encoding: "utf8" }).match(/S-1-5-[0-9-]+/)?.[0];
      if (!sid) throw new Error("Could not identify the local operator");
      execFileSync("icacls.exe", [fileURLToPath(configDirectory), "/inheritance:r", "/grant:r", "*" + sid + ":(OI)(CI)F", "*S-1-5-18:(OI)(CI)F"], { windowsHide: true });
    }
    value = { adminPassword: randomBytes(32).toString("hex"), readerPassword: randomBytes(32).toString("hex") };
    await writeFile(settingsFile, JSON.stringify(value), { flag: "wx", mode: 0o600 });
  }
  const compose = fileURLToPath(new URL("compose.yaml", integration));
  const env = { ...process.env, ALGOVERSE_RESOURCE_ADMIN_PASSWORD: value.adminPassword };
  docker(["compose", "-p", "algoverse-resources", "-f", compose,
    "up", "-d", "--no-recreate", "--no-build", "--pull", "never"], env);
}

async function withDatabase(operation) {
  const { adminPassword } = await settings();
  const client = new pg.Client({
    host: "127.0.0.1", port: 35433, database, user: administrator, password: adminPassword,
    connectionTimeoutMillis: 4000, statement_timeout: 20000,
  });
  try {
    await client.connect();
    const { rows: [target] } = await client.query("select current_database() as db, current_user as role");
    if (target.db !== database || target.role !== administrator) throw new Error("Invalid resource database target");
    return await operation(client);
  } finally {
    await client.end();
  }
}

async function writeTransaction(client, operation) {
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(73681943)");
    const result = await operation();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function migrate(client) {
  const migrations = await Promise.all(["001-resources.sql", "002-notebook-kind.sql", "003-project-kind.sql", "004-learning-content.sql", "005-chinese-editions.sql"]
    .map(file => readFile(new URL(file, integration), "utf8")));
  const { readerPassword } = await settings();
  return writeTransaction(client, async () => {
    const { rows: [existing] } = await client.query("SELECT to_regnamespace('resources') AS schema");
    if (!existing.schema) {
      await client.query(migrations[0]);
      await client.query("CREATE TABLE resources.schema_migrations (version integer PRIMARY KEY, checksum text NOT NULL)");
      await client.query("INSERT INTO resources.schema_migrations VALUES (1, $1)", [sha256(migrations[0])]);
      await client.query("CREATE ROLE " + reader + " LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '" + readerPassword + "'");
      await client.query("GRANT CONNECT ON DATABASE " + database + " TO " + reader);
      await client.query("GRANT USAGE ON SCHEMA resources TO " + reader);
      await client.query("GRANT SELECT ON resources.public_catalog, resources.public_chapters, resources.public_files TO " + reader);
    }
    const { rows: applied } = await client.query("SELECT version, checksum FROM resources.schema_migrations ORDER BY version");
    if (applied.length === 0 || applied.some(({ version, checksum }, index) =>
      version !== index + 1 || !migrations[index] || checksum !== sha256(migrations[index]))) {
      throw new Error("Resource migration checksum mismatch");
    }
    for (let index = applied.length; index < migrations.length; index++) {
      await client.query(migrations[index]);
      await client.query("INSERT INTO resources.schema_migrations VALUES ($1, $2)", [index + 1, sha256(migrations[index])]);
    }
  });
}

function prepare(id, directory) {
  if (!Object.hasOwn(manifest, id) || !directory) throw new Error("Supply an approved source ID and a bare Git directory");
  return prepareResource(id, manifest[id], directory);
}

function summarize({ id, revision, metadata, chapters, files, contentHash }) {
  const { root } = textbookStructure(metadata.format, chapters);
  return {
    id, revision, sourceUrl: metadata.sourceUrl, license: metadata.license, codeLicense: metadata.codeLicense,
    contentHash, chapters: chapters.map(({ path, title, sha256 }) => ({ path, title, sha256 })),
    files: Object.fromEntries(["image", "code", "companion"].map(kind => [kind, files.filter(file => file.kind === kind).length])),
    externalImages: metadata.imageExceptions,
    teachingStructure: {
      topics: chapters.length - root.size,
      folded: Array.from(root, ([path, chapter]) => ({ path, chapter })),
      recoveredReferences: metadata.teachingExtras?.map(({ chapter, path, sha256 }) => ({ chapter, path, sha256 })) ?? [],
      reviewCandidates: chapters.filter(({ path, body }) =>
        /(?:^|\/)(?:readme|contributing|changelog|acknowledgements?)\.[^.]+$/i.test(path) ||
        !root.has(path) && body.trim().length < 160
      ).map(({ path, title }) => ({ path, title })),
    },
    ...(metadata.format ? { fileInventory: files.map(({ path, kind, sha256, license }) => ({ path, kind, sha256, license })) } : {}),
  };
}

async function importBook(client, book) {
  return writeTransaction(client, async () => {
    const { id, repository, kind, revision, metadata, contentHash, subjects, chapters, files } = book;
    await client.query("INSERT INTO resources.sources VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [id, repository, kind]);
    const { rows: [source] } = await client.query("SELECT repository, kind FROM resources.sources WHERE id = $1", [id]);
    if (source.repository !== repository || source.kind !== kind) throw new Error("Source ID already belongs to another resource");
    const { rows: [existing] } = await client.query(
      "SELECT content_hash FROM resources.versions WHERE source_id = $1 AND revision = $2", [id, revision]);
    if (existing) {
      if (existing.content_hash !== contentHash) throw new Error("Existing revision differs from staged content");
      return { outcome: "unchanged", id, revision };
    }
    await client.query("INSERT INTO resources.versions (source_id, revision, content_hash, metadata) VALUES ($1, $2, $3, $4)",
      [id, revision, contentHash, metadata]);
    for (const subject of subjects) {
      await client.query("INSERT INTO resources.subjects VALUES ($1, $2) ON CONFLICT DO NOTHING", [subject.id, subject.title]);
      const { rows: [stored] } = await client.query("SELECT title FROM resources.subjects WHERE id = $1", [subject.id]);
      if (stored.title !== subject.title) throw new Error("Subject ID already has another title");
      await client.query("INSERT INTO resources.version_subjects VALUES ($1, $2, $3)", [id, revision, subject.id]);
    }
    for (const chapter of chapters) {
      await client.query(
        "INSERT INTO resources.chapters (source_id, revision, path, position, title, body, sha256, headings, images, structure) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [id, revision, chapter.path, chapter.position, chapter.title, chapter.body, chapter.sha256,
          JSON.stringify(chapter.headings), JSON.stringify(chapter.images), chapter.structure ? JSON.stringify(chapter.structure) : null]);
    }
    for (const file of files) {
      await client.query("INSERT INTO resources.files VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [id, revision, file.path, file.kind, file.mediaType, file.license, file.sha256, file.bytes]);
    }
    await client.query("INSERT INTO resources.import_jobs (source_id, revision) VALUES ($1, $2)", [id, revision]);
    return { outcome: "imported", id, revision, chapters: chapters.length, files: files.length };
  });
}

async function publication(client, id, nextRevision, expectedRevision) {
  return writeTransaction(client, async () => {
    const { rows: [current] } = await client.query("SELECT revision FROM resources.publications WHERE source_id = $1", [id]);
    if ((current?.revision ?? "none") !== expectedRevision) throw new Error("Publication changed since review");
    if (nextRevision === null) {
      await client.query("DELETE FROM resources.publications WHERE source_id = $1", [id]);
    } else if (nextRevision !== current?.revision) {
      await client.query(
        "INSERT INTO resources.publications (source_id, revision) VALUES ($1, $2) ON CONFLICT (source_id) DO UPDATE SET revision = excluded.revision, published_at = now()",
        [id, nextRevision]);
    }
    return { id, previous: current?.revision ?? null, published: nextRevision };
  });
}

async function compareVersions(client, id, revision, base) {
  const { rows: versions } = await client.query(
    "SELECT revision FROM resources.versions WHERE source_id = $1 AND revision IN ($2, $3)", [id, revision, base]);
  if (!versions.some(row => row.revision === revision) ||
    (base !== "none" && !versions.some(row => row.revision === base))) {
    throw new Error("Could not find an imported edition");
  }
  if (base === revision) return { id, revision, base, changes: [] };
  const { rows } = await client.query(
    "WITH entries AS (" +
    "SELECT revision, 'chapter' AS kind, path, sha256 || ':' || position AS fingerprint " +
    "FROM resources.chapters WHERE source_id = $1 AND revision IN ($2,$3) " +
    "UNION ALL SELECT revision, kind, path, sha256 || ':' || license FROM resources.files WHERE source_id = $1 AND revision IN ($2,$3)) " +
    "SELECT kind, path, CASE WHEN count(*) FILTER (WHERE revision = $2) = 0 THEN 'removed' " +
    "WHEN count(*) FILTER (WHERE revision = $3) = 0 THEN 'added' ELSE 'changed' END AS change " +
    "FROM entries GROUP BY kind, path HAVING count(DISTINCT fingerprint) > 1 OR count(*) = 1 ORDER BY kind, path",
    [id, revision, base],
  );
  return { id, revision, base, changes: rows };
}

async function syncCourses(client) {
  const { courses, aliases } = JSON.parse(await readFile(new URL("courses.json", integration), "utf8"));
  return writeTransaction(client, async () => {
    for (const [position, course] of courses.entries()) {
      await client.query(`INSERT INTO resources.courses VALUES ($1,$2,$3,$4)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title,position=excluded.position,engines=excluded.engines`,
      [course.id, course.title, position, course.engines ?? []]);
      for (const [index, source] of course.materials.entries()) {
        if (!Object.hasOwn(manifest, source) || manifest[source].linkOnly) throw new Error("Course material needs local content: " + source);
        await client.query(`INSERT INTO resources.course_sources VALUES ($1,$2,$3)
          ON CONFLICT(course_id,source_id) DO UPDATE SET position=excluded.position`, [course.id, source, index]);
      }
      await client.query("DELETE FROM resources.course_sources WHERE course_id=$1 AND NOT (source_id=ANY($2::text[]))", [course.id, course.materials]);
    }
    const ids = courses.map(course => course.id);
    await client.query("DELETE FROM resources.course_sources WHERE NOT (course_id=ANY($1::text[]))", [ids]);
    await client.query("DELETE FROM resources.courses WHERE NOT (id=ANY($1::text[]))", [ids]);
    for (const [previous, source] of Object.entries(aliases)) {
      if (!manifest[previous]?.linkOnly || !Object.hasOwn(manifest, source) || manifest[source].linkOnly) throw new Error("Invalid learning alias: " + previous);
      await client.query("INSERT INTO resources.source_aliases VALUES ($1,$2) ON CONFLICT(previous) DO UPDATE SET source_id=excluded.source_id", [previous, source]);
    }
    await client.query("DELETE FROM resources.source_aliases WHERE NOT (previous=ANY($1::text[]))", [Object.keys(aliases)]);
    return { courses: ids.length, aliases: Object.keys(aliases).length };
  });
}

const [action, id, input, expected, ...extra] = process.argv.slice(2);
try {
  let result;
  if (action === "db-up" && !id) {
    await startDatabase();
  } else if (action === "migrate" && !id) {
    await withDatabase(migrate);
  } else if (action === "sync-courses" && !id) {
    result = await withDatabase(syncCourses);
  } else if (action === "render-chapters" && id && !expected && (!input || Object.hasOwn(manifest, input))) {
    result = await withDatabase(client => renderPublishedChapters(client, id, input));
  } else if (action === "export-chinese" && id && input && !expected) {
    result = await withDatabase(client => exportChineseInput(client, manifest, id, input));
  } else if (action === "import-chinese" && id && input && !expected) {
    result = await withDatabase(client => writeTransaction(client, () => importChineseOutput(client, manifest, id, input)));
  } else if (action === "preview" && !expected) {
    result = summarize(prepare(id, input));
  } else if (action === "import" && !extra.length) {
    const book = prepare(id, input);
    if (book.contentHash !== expected) throw new Error("Supply the reviewed preview hash to import");
    result = await withDatabase(client => importBook(client, book));
  } else if (action === "diff" && !extra.length && revisionPattern.test(input) &&
    (expected === "none" || revisionPattern.test(expected))) {
    result = await withDatabase(client => compareVersions(client, id, input, expected));
  } else if (action === "publish" && !extra.length && revisionPattern.test(input) &&
    (expected === "none" || revisionPattern.test(expected))) {
    result = await withDatabase(client => publication(client, id, input, expected));
  } else if (action === "unpublish" && revisionPattern.test(input) && !expected) {
    result = await withDatabase(client => publication(client, id, null, input));
  } else {
    throw new Error("Use db-up, migrate, sync-courses, render-chapters, export-chinese, import-chinese, preview, import, diff, publish or unpublish");
  }
  if (result) console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.code && error.severity ? "Resource PostgreSQL error (" + error.code + ")" : error.message);
  process.exitCode = 1;
}
