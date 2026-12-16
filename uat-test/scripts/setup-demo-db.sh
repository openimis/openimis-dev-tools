#!/usr/bin/env bash
# (Re)creates the UAT database from the openIMIS demo dataset, next to the dev
# database in the dev-tools Postgres container, then migrates it:
#   1. CREATE DATABASE $UAT_DB_NAME, loaded with the init scripts the published
#      openimis-pgsql image runs on first start (schema + demo_db.sql); with --empty,
#      without demo_db.sql: only Admin and the reference lists, which is enough for the
#      suite since every spec relies on the UAT baseline (scripts/baseline.mjs), not on
#      demo records;
#   2. Django migrations, with backend/.env and the database name overridden;
#   3. Admin gets the Django superuser flag, on cores that have the column: since core
#      stopped deriving it from the legacy IsSystem role, the demo Admin cannot open
#      /api/admin, which the suite uses to pin module configuration and clear login
#      lockouts.
#
# Environment: UAT_ASSEMBLY (the openIMIS checkout, default the dev-tools checkout
# around uat-test), UAT_DB_NAME (default demo_imis, empty_imis with --empty),
# DB_CONTAINER (<assembly folder>-db-1, the compose name of its db service),
# PSQL_USER (IMISuser).
# Options: --force drops an existing database first; --empty skips the demo dataset;
# --from-db NAME copies database NAME of the same server instead of running the init
# scripts (for an image whose init scripts hold the schema only, e.g. the Cameroon
# one, whose own dev database was migrated and seeded separately). NAME must have no
# open connections (stop its backend first).
set -euo pipefail

force=false
empty=false
from_db=
while [ $# -gt 0 ]; do
  case "$1" in
    --force) force=true ;;
    --empty) empty=true ;;
    --from-db) from_db="${2:?--from-db needs a database name}"; shift ;;
    *) echo "Unknown option $1 (expected --force, --empty, --from-db NAME)" >&2; exit 1 ;;
  esac
  shift
done

UAT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEV_TOOLS="$(cd "${UAT_ASSEMBLY:-$UAT_DIR/..}" && pwd)"
if $empty; then DB="${UAT_DB_NAME:-empty_imis}"; else DB="${UAT_DB_NAME:-demo_imis}"; fi
CONTAINER="${DB_CONTAINER:-$(basename "$DEV_TOOLS")-db-1}"
PGUSER="${PSQL_USER:-IMISuser}"
psql_in() { docker exec -i "$CONTAINER" psql -U "$PGUSER" -v ON_ERROR_STOP=1 "$@"; }

if [ "$DB" = "${PSQL_DB_NAME:-test_imis}" ] || [ "$DB" = test_imis ]; then
  echo "Refusing to recreate the dev database '$DB'." >&2
  exit 1
fi

exists=$(psql_in -d postgres -Atc "select 1 from pg_database where datname = '$DB'")
if [ -n "$exists" ]; then
  if ! $force; then
    echo "Database $DB already exists; pass --force to recreate it." >&2
    exit 1
  fi
  psql_in -d postgres -c "DROP DATABASE \"$DB\" WITH (FORCE);"
fi

if [ -n "$from_db" ]; then
  psql_in -d postgres -c "CREATE DATABASE \"$DB\" OWNER \"$PGUSER\" TEMPLATE \"$from_db\";"
else
  psql_in -d postgres -c "CREATE DATABASE \"$DB\" OWNER \"$PGUSER\";"
  docker exec "$CONTAINER" sh -c '
    set -e
    for f in $(ls /docker-entrypoint-initdb.d/*.sql | sort); do
      if [ "$3" = true ] && [ "$(basename "$f")" = demo_db.sql ]; then echo "skipping $f"; continue; fi
      echo "loading $f"
      # Ownership goes to the loading user: a dump taken on another server (e.g. the
      # Cameroon image) names owner roles that do not exist here.
      sed -E "/^ALTER .* OWNER TO .*;\$/d" "$f" | psql -U "$1" -d "$2" -q -v ON_ERROR_STOP=1 > /tmp/uat_db_load.log 2>&1 || { tail -5 /tmp/uat_db_load.log; exit 1; }
    done' sh "$PGUSER" "$DB" "$empty"
fi

(
  cd "$DEV_TOOLS/backend/openIMIS"
  PSQL_DB_NAME="$DB" DB_NAME="$DB" DB_DEFAULT=PSQL \
    ../.venv/bin/python -m dotenv -f ../.env run --no-override \
    ../.venv/bin/python manage.py migrate --noinput
)

# Rows inserted with explicit ids (seed scripts, copied databases) can leave a
# sequence behind its table, and the next insert fails on the primary key (e.g.
# tblICDCodes in the Cameroon database): move such sequences up to the table's max.
psql_in -d "$DB" -q <<'SQL'
DO $$
DECLARE r record; mx bigint;
BEGIN
  FOR r IN
    SELECT table_name, column_name, pg_get_serial_sequence(format('public.%I', table_name), column_name) AS seq
    FROM information_schema.columns WHERE table_schema = 'public' AND column_default LIKE 'nextval(%'
  LOOP
    CONTINUE WHEN r.seq IS NULL;
    EXECUTE format('SELECT max(%I) FROM public.%I', r.column_name, r.table_name) INTO mx;
    IF mx IS NOT NULL THEN
      EXECUTE format('SELECT setval(%L, greatest(%s, (SELECT last_value FROM %s)))', r.seq, mx, r.seq);
    END IF;
  END LOOP;
END $$;
SQL

# Older cores have no such column: their Admin is a superuser through the IMIS
# Administrator role.
if [ -n "$(psql_in -d "$DB" -Atc "select 1 from information_schema.columns where table_name = 'core_User' and column_name = 'is_superuser'")" ]; then
  psql_in -d "$DB" -c "UPDATE \"core_User\" SET is_superuser = true WHERE username = 'Admin';"
fi
echo "Database $DB ready."
