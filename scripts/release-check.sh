#!/usr/bin/env bash
# Pack, unzip into a temp dir, run the README command, check /login, search the ZIP for personal data.
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
PORT="${PORT:-3999}"
[ -n "$(git status --porcelain)" ] && echo "WARN: uncommitted changes are NOT in the ZIP"
ZIP="$(bash scripts/pack.sh)"; echo "ZIP: $ZIP ($(du -h "$ZIP" | cut -f1), $(unzip -l "$ZIP" | tail -1 | awk '{print $2}') files)"
# Refuse to run if something already listens on the port: an old server would answer /login for us (see WORKLOG).
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "ABORT: port $PORT is already in use:"; lsof -nP -iTCP:"$PORT" -sTCP:LISTEN | awk 'NR>1{print "  pid", $2, $1}'
  exit 1
fi
TMP="$(mktemp -d)"
PGID=""
# Always clean up, on success, failure or interrupt: stop quickstart's WHOLE process group (npm → sh → next →
# next-server), then delete this run's temp dir (a full npm install + build, ~1 GB).
cleanup() {
  if [ -n "$PGID" ]; then
    kill -TERM -- "-$PGID" 2>/dev/null
    for _ in 1 2 3 4 5 6 7 8 9 10; do pgrep -g "$PGID" >/dev/null 2>&1 || break; sleep 1; done
    kill -KILL -- "-$PGID" 2>/dev/null
  fi
  cd "$ROOT" && rm -rf "${TMP:?}"
}
trap cleanup EXIT
unzip -q "$ZIP" -d "$TMP"; cd "$TMP/flowboard"

echo "== personal-data / secret search =="
HITS=0
check(){ local n; n=$(grep -rEIl -e "$1" . 2>/dev/null | grep -v node_modules || true); if [ -n "$n" ]; then echo "HIT [$2]:"; echo "$n" | head -20; HITS=1; fi; }
check "/Users/[A-Za-z0-9._-]+/" "home path"
check "sk-ant-[A-Za-z0-9_-]{10,}|(ghp|github_pat)_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY" "secret"
EMAILS=$(grep -rEIoh "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}" . | grep -viE "(@(example\.(com|org)|flowboard\.test|anthropic\.com|users\.noreply\.github\.com)|^hayk\.simonyan\.2002@gmail\.com)$" | sort -u || true)
# Never print the addresses themselves (this log is committed): only how many and in which files.
[ -n "$EMAILS" ] && { echo "HIT [email outside allowlist]: $(echo "$EMAILS" | wc -l | xargs) address(es) in:"; echo "$EMAILS" | while read -r e; do grep -rIlF "$e" . ; done | sort -u | head; HITS=1; }
# .redact.local patterns (JS regex, case-insensitive, may start with (?i)): counted by a Node script that never prints values.
if [ -f "$ROOT/.redact.local" ]; then
  node "$ROOT/scripts/check-redaction.mjs" "$PWD" || { echo "HIT [.redact.local pattern]"; HITS=1; }
fi
check "-Users-$(id -un)-" "OS username in a path"
ls -a | grep -E "^\.env$|node_modules|\.next|\.db$" && { echo "HIT: forbidden files in ZIP"; HITS=1; }
[ $HITS -eq 0 ] && echo "personal-data search: clean"

echo "== quickstart (PORT=$PORT) =="
# Job control puts the background job in its own process group (PGID = its PID), so cleanup can stop all of it.
set -m
PORT=$PORT npm run quickstart > "$TMP/quickstart.log" 2>&1 &
PGID=$!
set +m
CODE=000
READY=""
# Accept /login only after THIS run's own server printed its "Ready" line.
for i in $(seq 1 120); do
  sleep 5
  kill -0 "$PGID" 2>/dev/null || { echo "quickstart exited before it was ready"; break; }
  READY=$(grep -m1 "Ready in" "$TMP/quickstart.log" || true)
  [ -n "$READY" ] || continue
  CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:$PORT/login" || true)
  break
done
echo "own server ready line: ${READY:-<none>}"
echo "GET /login (own server) -> $CODE"; tail -15 "$TMP/quickstart.log"
echo "RESULT: login=$CODE ready=$([ -n "$READY" ] && echo yes || echo no) personal_data_hits=$HITS (process group stopped and temp dir removed on exit)"
[ -n "$READY" ] && [ "$CODE" = "200" ] && [ $HITS -eq 0 ]
