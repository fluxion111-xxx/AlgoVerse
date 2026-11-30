CREATE SCHEMA resources;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CONNECT ON DATABASE algoverse_resources FROM PUBLIC;

CREATE TABLE resources.sources (
  id text PRIMARY KEY,
  repository text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('textbook', 'code', 'lab', 'index'))
);

CREATE TABLE resources.versions (
  source_id text NOT NULL REFERENCES resources.sources(id),
  revision text NOT NULL CHECK (revision ~ '^[a-f0-9]{40}$'),
  content_hash text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  metadata jsonb NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, revision)
);

CREATE TABLE resources.publications (
  source_id text PRIMARY KEY,
  revision text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (source_id, revision) REFERENCES resources.versions(source_id, revision)
);

CREATE TABLE resources.subjects (
  id text PRIMARY KEY,
  title text NOT NULL
);

CREATE TABLE resources.version_subjects (
  source_id text NOT NULL,
  revision text NOT NULL,
  subject_id text NOT NULL REFERENCES resources.subjects(id),
  PRIMARY KEY (source_id, revision, subject_id),
  FOREIGN KEY (source_id, revision) REFERENCES resources.versions(source_id, revision)
);

CREATE TABLE resources.chapters (
  source_id text NOT NULL,
  revision text NOT NULL,
  path text NOT NULL,
  position integer NOT NULL CHECK (position >= 0),
  title text NOT NULL,
  body text NOT NULL,
  sha256 text NOT NULL,
  headings jsonb NOT NULL,
  images jsonb NOT NULL,
  search_document tsvector GENERATED ALWAYS AS
    (to_tsvector('simple', title || ' ' || regexp_replace(body, '([一-龯])', ' \1 ', 'g'))) STORED,
  PRIMARY KEY (source_id, revision, path),
  UNIQUE (source_id, revision, position),
  FOREIGN KEY (source_id, revision) REFERENCES resources.versions(source_id, revision)
);
CREATE INDEX chapter_search ON resources.chapters USING gin (search_document);

CREATE TABLE resources.files (
  source_id text NOT NULL,
  revision text NOT NULL,
  path text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('image', 'code', 'companion')),
  media_type text NOT NULL,
  license text NOT NULL,
  sha256 text NOT NULL,
  content bytea NOT NULL,
  PRIMARY KEY (source_id, revision, path),
  FOREIGN KEY (source_id, revision) REFERENCES resources.versions(source_id, revision)
);

CREATE TABLE resources.import_jobs (
  source_id text NOT NULL,
  revision text NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, revision),
  FOREIGN KEY (source_id, revision) REFERENCES resources.versions(source_id, revision)
);

CREATE VIEW resources.public_catalog AS
SELECT s.id, s.repository, s.kind, p.revision, p.published_at, v.content_hash, v.imported_at, v.metadata,
  (SELECT jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title) ORDER BY t.id)
   FROM resources.version_subjects vs
   JOIN resources.subjects t ON t.id = vs.subject_id
   WHERE vs.source_id = p.source_id AND vs.revision = p.revision) AS subjects
FROM resources.publications p
JOIN resources.sources s ON s.id = p.source_id
JOIN resources.versions v USING (source_id, revision);

CREATE VIEW resources.public_chapters AS
SELECT c.* FROM resources.chapters c JOIN resources.publications p USING (source_id, revision);

CREATE VIEW resources.public_files AS
SELECT f.* FROM resources.files f JOIN resources.publications p USING (source_id, revision);
