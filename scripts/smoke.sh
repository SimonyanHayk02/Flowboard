#!/usr/bin/env bash
# Two-role API smoke test against a running server (default http://localhost:3000). Seeded test accounts only.
# Usage: bash scripts/smoke.sh [base-url]   — prints one line per check and a final PASS/FAIL count.
set -u
BASE=${1:-http://localhost:3000}
TMP=$(mktemp -d)
ADMIN=$TMP/admin.jar; MEMBER=$TMP/member.jar
pass=0; fail=0
check() { # name expected actual
  if [ "$2" = "$3" ]; then pass=$((pass+1)); echo "PASS $1 ($3)"; else fail=$((fail+1)); echo "FAIL $1: expected $2, got $3"; fi
}
req() { # jar method path [body] -> prints "<status> <body>"
  local jar=$1 m=$2 p=$3 b=${4:-}
  if [ -n "$b" ]; then curl -s -b "$jar" -c "$jar" -X "$m" -H 'Content-Type: application/json' -d "$b" -w '\n%{http_code}' "$BASE$p"
  else curl -s -b "$jar" -c "$jar" -X "$m" -w '\n%{http_code}' "$BASE$p"; fi
}
code() { tail -n1; }
json() { sed '$d'; }

check "GET /login" 200 "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/login")"
check "member login" 200 "$(req "$MEMBER" POST /api/auth/login '{"email":"mila@flowboard.test","password":"member1234"}' | code)"
check "admin login" 200 "$(req "$ADMIN" POST /api/auth/login '{"email":"admin@flowboard.test","password":"admin1234"}' | code)"
check "inactive login rejected" 401 "$(req "$TMP/x.jar" POST /api/auth/login '{"email":"olga@flowboard.test","password":"member1234"}' | code)"
check "board API (member)" 200 "$(req "$MEMBER" GET /api/tasks | code)"
check "users list (member)" 200 "$(req "$MEMBER" GET /api/users | code)"

R=$(req "$MEMBER" POST /api/tasks '{"title":"Smoke test task","status":"BACKLOG"}')
check "create task (member)" 201 "$(echo "$R" | code)"
TID=$(echo "$R" | json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).data.id)}catch{console.log("")}})')
check "move task to IN_PROGRESS" 200 "$(req "$MEMBER" POST "/api/tasks/$TID/move" '{"status":"IN_PROGRESS"}' | code)"
FOREIGN=$(req "$MEMBER" GET /api/tasks | json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const t=JSON.parse(s).data.find(x=>x.status!=="DONE");console.log(t?t.id:"")})')
check "move with neighbour from another column → 400" 400 "$(req "$MEMBER" POST "/api/tasks/$TID/move" "$(printf '{"status":"DONE","beforeId":"%s"}' "$FOREIGN")" | code)"
check "comment" 201 "$(req "$MEMBER" POST "/api/tasks/$TID/comments" '{"body":"smoke comment"}' | code)"
check "member archives someone else's task → 403" 403 "$(req "$MEMBER" POST /api/tasks/seed-task-04/archive '{}' | code)"
check "assign inactive user → 409" 409 "$(req "$MEMBER" PATCH "/api/tasks/$TID" "{\"assigneeId\":\"$(req "$ADMIN" GET /api/admin/users | json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const u=JSON.parse(s).data.find(x=>x.email==="olga@flowboard.test");console.log(u?u.id:"")})')\"}" | code)"
check "archive own task" 200 "$(req "$MEMBER" POST "/api/tasks/$TID/archive" '{}' | code)"
check "restore own task" 200 "$(req "$MEMBER" POST "/api/tasks/$TID/restore" '{}' | code)"
check "mass assignment rejected → 400" 400 "$(req "$MEMBER" PATCH "/api/tasks/$TID" '{"creatorId":"x"}' | code)"

check "member GET /api/admin/users → 403" 403 "$(req "$MEMBER" GET /api/admin/users | code)"
check "member POST /api/admin/users → 403" 403 "$(req "$MEMBER" POST /api/admin/users '{"email":"x@flowboard.test","name":"X","password":"password123"}' | code)"
check "member PATCH /api/admin/users with invalid body → 403 (F2)" 403 "$(req "$MEMBER" PATCH /api/admin/users/x '{}' | code)"
BIG=$(node -e 'console.log(JSON.stringify({email:"a",password:"x".repeat(70000)}))')
check "oversized login body → 400 (F4)" 400 "$(req "$TMP/y.jar" POST /api/auth/login "$BIG" | code)"
check "admin GET /api/admin/users" 200 "$(req "$ADMIN" GET /api/admin/users | code)"
check "no passwordHash in admin users" 0 "$(req "$ADMIN" GET /api/admin/users | grep -c passwordHash)"
EMAIL="smoke$(date +%s)@flowboard.test"
BODY=$(printf '{"email":"%s","name":"Smoke User","password":"password123"}' "$EMAIL")
check "admin creates user" 201 "$(req "$ADMIN" POST /api/admin/users "$BODY" | code)"
ME=$(req "$ADMIN" GET /api/auth/me | json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).data.id))')
check "admin self-demote → 409" 409 "$(req "$ADMIN" PATCH "/api/admin/users/$ME" '{"role":"MEMBER"}' | code)"
check "admin self-deactivate → 409" 409 "$(req "$ADMIN" PATCH "/api/admin/users/$ME" '{"isActive":false}' | code)"
check "cross-origin mutation → 403" 403 "$(curl -s -o /dev/null -w '%{http_code}' -b "$MEMBER" -H 'Origin: http://evil.test' -H 'Content-Type: application/json' -d '{"title":"x"}' "$BASE/api/tasks")"
check "logout" 204 "$(req "$MEMBER" POST /api/auth/logout '{}' | code)"
check "after logout → 401" 401 "$(req "$MEMBER" GET /api/tasks | code)"

rm -rf "$TMP"
echo "SMOKE: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
