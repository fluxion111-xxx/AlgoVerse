#!/bin/sh
set -eu
node /app/algoverse-session-guard.cjs &
guard_pid=$!
npm run backend &
backend_pid=$!
trap 'kill "$guard_pid" "$backend_pid" 2>/dev/null || true; wait; exit 0' TERM INT
while kill -0 "$guard_pid" 2>/dev/null && kill -0 "$backend_pid" 2>/dev/null; do sleep 1; done
kill "$guard_pid" "$backend_pid" 2>/dev/null || true
wait || true
exit 1
