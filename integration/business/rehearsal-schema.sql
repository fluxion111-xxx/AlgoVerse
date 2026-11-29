-- Rehearsal-only metadata. Never run in algoverse_business or an identity DB.
CREATE SCHEMA rehearsal;
REVOKE ALL ON SCHEMA rehearsal FROM PUBLIC;
CREATE TABLE rehearsal.installation (
  batch_id uuid PRIMARY KEY,
  manifest_sha256 text NOT NULL,
  business_schema_sha256 text NOT NULL
);
CREATE TABLE rehearsal.batches (
  id uuid PRIMARY KEY,
  manifest_sha256 text NOT NULL,
  source_files integer NOT NULL CHECK(source_files=835),
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE rehearsal.source_owners (
  batch_id uuid NOT NULL REFERENCES rehearsal.batches(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES business.owners(id),
  source_directory_digest text NOT NULL,
  resolution_state text NOT NULL DEFAULT 'unresolved' CHECK(resolution_state='unresolved'),
  PRIMARY KEY(batch_id,owner_id),
  UNIQUE(batch_id,source_directory_digest)
);
CREATE TABLE rehearsal.source_records (
  batch_id uuid NOT NULL REFERENCES rehearsal.batches(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  relative_path text NOT NULL,
  namespace text NOT NULL,
  record_key text NOT NULL,
  raw_bytes bytea NOT NULL,
  source_sha256 text NOT NULL,
  source_bytes integer NOT NULL,
  source_mtime timestamptz NOT NULL,
  payload jsonb NOT NULL,
  FOREIGN KEY(batch_id,owner_id) REFERENCES rehearsal.source_owners(batch_id,owner_id) ON DELETE CASCADE,
  PRIMARY KEY(batch_id,relative_path),
  UNIQUE(batch_id,owner_id,namespace,record_key),
  CHECK(octet_length(raw_bytes)=source_bytes),
  CHECK(encode(sha256(raw_bytes),'hex')=source_sha256),
  CHECK(payload=convert_from(raw_bytes,'UTF8')::jsonb)
);
ALTER TABLE rehearsal.source_owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE rehearsal.source_owners FORCE ROW LEVEL SECURITY;
ALTER TABLE rehearsal.source_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE rehearsal.source_records FORCE ROW LEVEL SECURITY;
CREATE POLICY unresolved_owner_scope ON rehearsal.source_owners USING (
  owner_id = nullif(current_setting('algoverse.owner_id',true),'')::uuid
);
CREATE POLICY source_record_scope ON rehearsal.source_records USING (
  owner_id = nullif(current_setting('algoverse.owner_id',true),'')::uuid
);
GRANT USAGE ON SCHEMA rehearsal,business TO algoverse_rehearsal_reader;
GRANT SELECT ON rehearsal.source_owners,rehearsal.source_records,
  business.records,business.learning_progress,business.practice_records,business.practice_attempts
  TO algoverse_rehearsal_reader;
