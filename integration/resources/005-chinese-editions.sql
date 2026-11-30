CREATE TABLE resources.chinese_editions (
  source_id text NOT NULL,
  revision text NOT NULL,
  title text NOT NULL CHECK (length(title) > 0),
  PRIMARY KEY (source_id, revision),
  FOREIGN KEY (source_id, revision) REFERENCES resources.versions(source_id, revision)
);

CREATE TABLE resources.chinese_chapters (
  source_id text NOT NULL,
  revision text NOT NULL,
  path text NOT NULL,
  title text NOT NULL CHECK (length(title) > 0),
  body text NOT NULL CHECK (length(body) > 0),
  structure jsonb,
  heading_ids jsonb NOT NULL,
  original_sha256 text NOT NULL CHECK (original_sha256 ~ '^[a-f0-9]{64}$'),
  processor text NOT NULL,
  prose_units integer NOT NULL CHECK (prose_units > 0),
  PRIMARY KEY (source_id, revision, path),
  FOREIGN KEY (source_id, revision) REFERENCES resources.chinese_editions(source_id, revision),
  FOREIGN KEY (source_id, revision, path) REFERENCES resources.chapters(source_id, revision, path)
);

CREATE VIEW resources.public_chinese_editions AS
SELECT z.* FROM resources.chinese_editions z JOIN resources.publications p USING (source_id, revision);

CREATE OR REPLACE VIEW resources.public_chapters AS
SELECT c.*, d.body AS presentation,
  z.title AS chinese_title, z.body AS chinese_body, z.structure AS chinese_structure,
  z.heading_ids AS chinese_heading_ids, z.processor AS chinese_processor
FROM resources.chapters c JOIN resources.publications p USING (source_id, revision)
LEFT JOIN resources.chapter_presentations d USING (source_id, revision, path)
LEFT JOIN resources.chinese_chapters z ON z.source_id = c.source_id AND z.revision = c.revision
  AND z.path = c.path AND z.original_sha256 = c.sha256;

GRANT SELECT ON resources.public_chinese_editions TO algoverse_resources_reader;
