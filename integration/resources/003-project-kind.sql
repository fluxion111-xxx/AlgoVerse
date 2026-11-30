ALTER TABLE resources.sources
  DROP CONSTRAINT sources_kind_check,
  ADD CONSTRAINT sources_kind_check CHECK (kind IN ('textbook', 'code', 'lab', 'index', 'notebook', 'project'));
