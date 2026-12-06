#!/usr/bin/env bash
set -euo pipefail

# Executes a real dump/restore into disposable databases. It never accepts a
# production URL: RESTORE_DRILL_DATABASE_URL must explicitly name a test DB.
: "${RESTORE_DRILL_DATABASE_URL:?Set RESTORE_DRILL_DATABASE_URL to a disposable PostgreSQL database}"
case "$RESTORE_DRILL_DATABASE_URL" in
  *terrafield_test*|*terrafield_drill*) ;;
  *) echo "Refusing restore drill: URL must explicitly contain terrafield_test or terrafield_drill" >&2; exit 2 ;;
esac

command -v pg_dump >/dev/null || { echo "pg_dump is required" >&2; exit 2; }
command -v pg_restore >/dev/null || { echo "pg_restore is required" >&2; exit 2; }
command -v psql >/dev/null || { echo "psql is required" >&2; exit 2; }

base="${RESTORE_DRILL_DATABASE_URL%%\?*}"
db_name="${base##*/}"
case "$db_name" in
  terrafield_test|terrafield_drill) ;;
  *) echo "Refusing restore drill: unexpected database name '$db_name'" >&2; exit 2 ;;
esac
admin_url="${base%/*}/postgres"
drill_db="terrafield_drill_$(date +%s)_$$"
workdir="$(mktemp -d)"
cleanup() {
  psql "$admin_url" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$drill_db\";" >/dev/null 2>&1 || true
  rm -rf "$workdir"
}
trap cleanup EXIT

psql "$admin_url" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$drill_db\";" >/dev/null
pg_dump "$RESTORE_DRILL_DATABASE_URL" -Fc -f "$workdir/source.dump"
# Newer pg_dump clients emit SET transaction_timeout, unknown to older servers; strip it before replay.
pg_restore --no-owner --no-privileges --file="$workdir/restore.sql" "$workdir/source.dump"
grep -v '^SET transaction_timeout' "$workdir/restore.sql" > "$workdir/restore.filtered.sql"
psql "${base%/*}/$drill_db" --single-transaction --set=ON_ERROR_STOP=1 --file="$workdir/restore.filtered.sql" >/dev/null

source_migrations="$(psql "$RESTORE_DRILL_DATABASE_URL" -Atc 'SELECT count(*) FROM "_prisma_migrations";')"
restored_migrations="$(psql "${base%/*}/$drill_db" -Atc 'SELECT count(*) FROM "_prisma_migrations";')"
source_tables="$(psql "$RESTORE_DRILL_DATABASE_URL" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")"
restored_tables="$(psql "${base%/*}/$drill_db" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")"

if [[ "$source_migrations" != "$restored_migrations" || "$source_tables" != "$restored_tables" ]]; then
  echo "Restore verification failed: migrations $source_migrations/$restored_migrations, tables $source_tables/$restored_tables" >&2
  exit 1
fi

printf '{"ok":true,"sourceMigrations":%s,"restoredMigrations":%s,"sourceTables":%s,"restoredTables":%s,"artifactBytes":%s}\n' \
  "$source_migrations" "$restored_migrations" "$source_tables" "$restored_tables" "$(stat -c %s "$workdir/source.dump")"
