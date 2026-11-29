CREATE SCHEMA business;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA business FROM PUBLIC;

CREATE TABLE business.owners (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('guest','user')),
  guest_digest text UNIQUE,
  main_user_id text UNIQUE,
  issuer text,
  subject text,
  claimed_by uuid REFERENCES business.owners(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (issuer, subject),
  CHECK ((kind='guest' AND guest_digest IS NOT NULL AND guest_digest ~ '^[a-f0-9]{64}$' AND main_user_id IS NULL AND issuer IS NULL AND subject IS NULL)
      OR (kind='user' AND guest_digest IS NULL AND main_user_id IS NOT NULL AND issuer IS NOT NULL AND subject IS NOT NULL AND claimed_by IS NULL))
);
CREATE TABLE business.records (
  owner_id uuid NOT NULL REFERENCES business.owners(id),
  namespace text NOT NULL,
  record_key text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, namespace, record_key)
);
CREATE TABLE business.learning_progress (
  owner_id uuid NOT NULL REFERENCES business.owners(id),
  record_key text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND payload ? 'readAt'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, record_key)
);
CREATE TABLE business.practice_records (
  owner_id uuid NOT NULL REFERENCES business.owners(id),
  record_key text NOT NULL,
  payload jsonb NOT NULL CHECK (payload ? 'correct' AND jsonb_typeof(payload->'correct')='boolean'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id, record_key)
);
CREATE TABLE business.practice_attempts (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES business.owners(id),
  record_key text NOT NULL,
  payload jsonb NOT NULL CHECK (payload ? 'correct' AND jsonb_typeof(payload->'correct')='boolean'),
  attempted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX practice_attempts_owner_time ON business.practice_attempts(owner_id,attempted_at DESC);
CREATE INDEX experiment_records_owner_namespace ON business.records(owner_id,namespace text_pattern_ops);
CREATE TABLE business.guest_claims (
  guest_id uuid PRIMARY KEY REFERENCES business.owners(id),
  user_id uuid NOT NULL REFERENCES business.owners(id),
  claimed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Runtime role owns no tables and cannot disable row policies or run DDL.
GRANT USAGE ON SCHEMA business TO algoverse_business_app;
GRANT SELECT,INSERT,UPDATE ON business.owners TO algoverse_business_app;
GRANT SELECT,INSERT ON business.guest_claims TO algoverse_business_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON business.records,business.learning_progress,business.practice_records,business.practice_attempts TO algoverse_business_app;

ALTER TABLE business.records ENABLE ROW LEVEL SECURITY;
ALTER TABLE business.records FORCE ROW LEVEL SECURITY;
ALTER TABLE business.learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE business.learning_progress FORCE ROW LEVEL SECURITY;
ALTER TABLE business.practice_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE business.practice_records FORCE ROW LEVEL SECURITY;
ALTER TABLE business.practice_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE business.practice_attempts FORCE ROW LEVEL SECURITY;

CREATE POLICY record_owner ON business.records USING (
  owner_id = nullif(current_setting('algoverse.owner_id',true),'')::uuid OR
  owner_id = nullif(current_setting('algoverse.claim_source',true),'')::uuid
);
CREATE POLICY learning_owner ON business.learning_progress USING (
  owner_id = nullif(current_setting('algoverse.owner_id',true),'')::uuid OR
  owner_id = nullif(current_setting('algoverse.claim_source',true),'')::uuid
);
CREATE POLICY practice_owner ON business.practice_records USING (
  owner_id = nullif(current_setting('algoverse.owner_id',true),'')::uuid OR
  owner_id = nullif(current_setting('algoverse.claim_source',true),'')::uuid
);
CREATE POLICY attempt_owner ON business.practice_attempts USING (
  owner_id = nullif(current_setting('algoverse.owner_id',true),'')::uuid OR
  owner_id = nullif(current_setting('algoverse.claim_source',true),'')::uuid
);
