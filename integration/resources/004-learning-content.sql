ALTER TABLE resources.chapters ADD COLUMN structure jsonb;

CREATE TABLE resources.chapter_presentations (
  source_id text NOT NULL,
  revision text NOT NULL,
  path text NOT NULL,
  body text NOT NULL CHECK (length(body) > 0),
  processor text NOT NULL,
  PRIMARY KEY (source_id, revision, path),
  FOREIGN KEY (source_id, revision, path) REFERENCES resources.chapters(source_id, revision, path)
);

CREATE OR REPLACE VIEW resources.public_chapters AS
SELECT c.*, d.body AS presentation
FROM resources.chapters c JOIN resources.publications p USING (source_id, revision)
LEFT JOIN resources.chapter_presentations d USING (source_id, revision, path);

CREATE TABLE resources.courses (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL,
  position integer NOT NULL,
  engines text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE resources.course_sources (
  course_id text NOT NULL REFERENCES resources.courses(id),
  source_id text NOT NULL REFERENCES resources.sources(id),
  position integer NOT NULL,
  PRIMARY KEY (course_id, source_id)
);

CREATE TABLE resources.source_aliases (
  previous text PRIMARY KEY REFERENCES resources.sources(id),
  source_id text NOT NULL REFERENCES resources.sources(id),
  CHECK (previous <> source_id)
);

GRANT SELECT ON resources.courses, resources.course_sources, resources.source_aliases TO algoverse_resources_reader;
