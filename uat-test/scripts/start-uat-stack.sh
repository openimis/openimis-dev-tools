#!/usr/bin/env bash
# Starts a UAT stack next to the regular dev stack (:3000 -> :8000), on the demo
# dataset database:
#   backend  :8001  (backend/.env, with the database names overridden)
#   frontend :3001  (same assembly, /api proxied to :8001; see vite.uat.config.mjs)
#            built for production and served by `vite preview`, like a deployed
#            instance (~2 min build; a page loads in ~1 s instead of 10-20 s from the
#            dev server). UAT_FRONTEND_MODE=dev serves the sources instead (picks up
#            module edits without a rebuild).
# Then run the suite with:  node scripts/run-uat.mjs --base-url http://localhost:3001
#
# An assembly without frontend/vite.config.js (Create React App, older releases) is
# served by scripts/serve-front.mjs, in front of the react-scripts dev server on
# UAT_FRONTEND_PORT+1 by default (UAT_FRONTEND_MODE=dev): a production build names the
# fe-core styles jss<n> instead of <Component>-<rule>-<n>, and specs select some of
# them (e.g. paperHeaderTitle). UAT_FRONTEND_MODE=build serves a react-scripts build.
#
# Environment: UAT_ASSEMBLY (the openIMIS checkout to run, default the dev-tools
# checkout around uat-test), UAT_DB_NAME (default demo_imis), UAT_BACKEND_PORT (8001),
# UAT_FRONTEND_PORT (3001), UAT_FRONTEND_MODE (build | dev; default build, dev for CRA).
# Logs go to uat-test/logs/. Ctrl-C stops both servers.
set -euo pipefail

UAT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEV_TOOLS="$(cd "${UAT_ASSEMBLY:-$UAT_DIR/..}" && pwd)"
# Same assembly for the child processes (vite.uat.config.mjs, run-uat.mjs).
export UAT_ASSEMBLY="$DEV_TOOLS"
DB_NAME_UAT="${UAT_DB_NAME:-demo_imis}"
BACKEND_PORT="${UAT_BACKEND_PORT:-8001}"
FRONTEND_PORT="${UAT_FRONTEND_PORT:-3001}"
FRONTEND_MODE="${UAT_FRONTEND_MODE:-}"
LOG_DIR="$UAT_DIR/logs"
mkdir -p "$LOG_DIR"
# The runner (run-uat.mjs, cypress.config.js) reads the assembly this stack runs from
# here when UAT_ASSEMBLY is not set in its own shell (scripts/lib/assembly.mjs).
echo "$DEV_TOOLS" >"$LOG_DIR/stack-assembly"

pids=()
cleanup() { [ ${#pids[@]} -gt 0 ] && kill "${pids[@]}" 2>/dev/null || true; }
trap cleanup EXIT INT TERM

# Variables already in the environment win over backend/.env (--no-override), as
# with the VS Code launch configuration that injects the same file.
(
  cd "$DEV_TOOLS/backend/openIMIS"
  PSQL_DB_NAME="$DB_NAME_UAT" DB_NAME="$DB_NAME_UAT" DB_DEFAULT=PSQL \
    ../.venv/bin/python -m dotenv -f ../.env run --no-override \
    ../.venv/bin/python manage.py runserver "0.0.0.0:$BACKEND_PORT" --noreload
) >"$LOG_DIR/backend.log" 2>&1 &
pids+=($!)

export UAT_FRONTEND_PORT="$FRONTEND_PORT" UAT_API_TARGET="http://localhost:$BACKEND_PORT"
# react-scripts 4 (webpack 4) needs the legacy OpenSSL provider on Node 17+.
cra_env=(NODE_OPTIONS=--openssl-legacy-provider PUBLIC_URL=/front GENERATE_SOURCEMAP=false BROWSER=none)
if [ ! -f "$DEV_TOOLS/frontend/vite.config.js" ] && [ "${FRONTEND_MODE:-dev}" = dev ]; then
  cra_port=$((FRONTEND_PORT + 1))
  echo "Starting the react-scripts dev server on :$cra_port (log: $LOG_DIR/cra.log)..."
  # The page's hot-reload socket goes straight to the dev server, not through serve-front.
  (cd "$DEV_TOOLS/frontend" && env "${cra_env[@]}" PORT=$cra_port WDS_SOCKET_PORT=$cra_port npx react-scripts start) \
    >"$LOG_DIR/cra.log" 2>&1 &
  pids+=($!)
  front_cmd=(node "$UAT_DIR/scripts/serve-front.mjs" "http://localhost:$cra_port")
elif [ ! -f "$DEV_TOOLS/frontend/vite.config.js" ]; then
  echo "Building the frontend with react-scripts (log: $LOG_DIR/build.log)..."
  (cd "$DEV_TOOLS/frontend" && env "${cra_env[@]}" npx react-scripts build) >"$LOG_DIR/build.log" 2>&1 \
    || { echo "Frontend build failed; see $LOG_DIR/build.log" >&2; exit 1; }
  front_cmd=(node "$UAT_DIR/scripts/serve-front.mjs" build)
elif [ "${FRONTEND_MODE:-build}" = build ]; then
  echo "Building the frontend (log: $LOG_DIR/build.log)..."
  (cd "$DEV_TOOLS/frontend" && npx vite build --config "$UAT_DIR/vite.uat.config.mjs") >"$LOG_DIR/build.log" 2>&1 \
    || { echo "Frontend build failed; see $LOG_DIR/build.log" >&2; exit 1; }
  front_cmd=(npx vite preview --config "$UAT_DIR/vite.uat.config.mjs")
else
  front_cmd=(npx vite --config "$UAT_DIR/vite.uat.config.mjs")
fi
(cd "$DEV_TOOLS/frontend" && "${front_cmd[@]}") >"$LOG_DIR/frontend.log" 2>&1 &
pids+=($!)

echo "Waiting for the UAT stack (logs in $LOG_DIR)..."
for _ in $(seq 1 100); do
  be=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' \
    -d '{"query":"{ __typename }"}' "http://localhost:$BACKEND_PORT/api/graphql" || true)
  fe=$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$FRONTEND_PORT/front/" || true)
  if [ "$be" = 200 ] && [ "$fe" = 200 ]; then
    echo "UAT stack ready: http://localhost:$FRONTEND_PORT/front/ (backend :$BACKEND_PORT, database $DB_NAME_UAT)"
    wait
    exit 0
  fi
  sleep 3
done
echo "UAT stack did not start; see $LOG_DIR" >&2
exit 1
