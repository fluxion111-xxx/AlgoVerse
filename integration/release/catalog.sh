#!/bin/sh
set -eu
export PGHOST=resources PGUSER=algoverse_resources_admin PGDATABASE=algoverse_resources
export PGPASSWORD="$(cat /run/admin/password)"
reader="$(cat /run/reader/password)"
case "$reader" in ''|*[!0-9a-f]*) exit 1;; esac
# One transaction protects against a partial import or two simultaneous starts.
sql=/tmp/bootstrap.sql
trap 'rm -f "$sql" /tmp/release-data.sql' EXIT
umask 077
printf '%s\n' 'SELECT pg_advisory_xact_lock(73681943);' "SELECT to_regclass('resources.public_catalog') IS NULL AS fresh \\gset" '\if :fresh' > "$sql"
printf "CREATE ROLE algoverse_resources_reader LOGIN PASSWORD '%s';\n" "$reader" >> "$sql"
for migration in /schema/[0-9]*.sql; do cat "$migration" >> "$sql"; printf '\n' >> "$sql"; done
cat >> "$sql" <<'SQL'
CREATE TABLE resources.schema_migrations(version integer PRIMARY KEY, checksum text NOT NULL);
GRANT CONNECT ON DATABASE algoverse_resources TO algoverse_resources_reader;
GRANT USAGE ON SCHEMA resources TO algoverse_resources_reader;
GRANT SELECT ON resources.public_catalog, resources.public_chapters, resources.public_files, resources.public_chinese_editions TO algoverse_resources_reader;
SQL
for migration in /schema/[0-9]*.sql; do
  version="$(basename "$migration" | cut -d- -f1 | sed 's/^0*//')"
  digest="$(sed 's/\r$//' "$migration" | sha256sum | cut -d' ' -f1)"
  printf "INSERT INTO resources.schema_migrations VALUES (%s,'%s');\n" "$version" "$digest" >> "$sql"
done
if [ "$(psql -XtAc "select to_regclass('resources.public_catalog') is null")" = t ]; then
  digest="$(sed -n 's/\r$//; s/^[[:space:]]*"sha256": "\([0-9a-f]\{64\}\)",$/\1/p' /catalog/sources.json | head -1)"
  printf '%s  /catalog/published.sql.gz\n' "$digest" | sha256sum -c - >/dev/null
  gzip -cd /catalog/published.sql.gz > /tmp/release-data.sql
fi
printf '%s\n' '\i /tmp/release-data.sql' >> "$sql"
printf '%s\n' '\endif' >> "$sql"
psql -X -q --single-transaction --set ON_ERROR_STOP=1 -f "$sql" >/dev/null
PGUSER=algoverse_resources_reader PGPASSWORD="$reader" psql -X -tAc 'select count(*) from resources.public_catalog'
