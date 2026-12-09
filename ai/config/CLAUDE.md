# Flowboard — rules for Claude Code and subagents
Team task tracker, timed assignment (hard deadline 2026-12-10 02:58:36 +04). Frozen contract: `specs/api.md`.

## Product
- Email/password login; roles `ADMIN`, `MEMBER`; inactive users are rejected on login and on every request.
- One board, fixed columns `BACKLOG`, `TODO`, `IN_PROGRESS`, `DONE`. Tasks: create, edit, move/reorder (dnd-kit
  pointer/touch/keyboard + Status select in the dialog), archive, restore. Fields: title, description, assignee,
  due date (date-only), comments. Admin: list/create users, change role, activate/deactivate, set password.
- Acceptance: `npm run quickstart` (Node >=20 only) installs, migrates, seeds, serves http://localhost:3000.
  Member 403 on `/api/admin/*`. Last active admin / self demote-deactivate → 409. Inactive assignee → 409.
  No response contains `passwordHash`.
- Non-goals: editable columns, multiple boards, real-time, password recovery, attachments, comment deletion,
  login rate limiting; concurrent edits are last-write-wins.

## Stack (pinned; never add or upgrade packages)
Next.js App Router, TS strict, Prisma 6 (>=6.2) + SQLite, bcryptjs, jose, Zod, TanStack Query, dnd-kit,
Tailwind + shadcn/ui, Vitest, Playwright.

## Architecture
`route handler → service → Prisma`. No repository layer.
- Handlers (`src/app/api/**`): same-origin + JSON-only check on mutations, `getAuthContext()` (DB re-check of
  user/role/isActive), Zod parse, one service call, `AppError` → HTTP. No business logic.
- Services (`src/modules/<m>/service.ts`) own business rules and **all** authorization (`src/lib/permissions.ts`);
  return DTOs via `dto.ts` mappers. `dto.ts` = types + pure mappers, no Prisma import; clients use `import type`.
- Server Components: auth/redirect + pass user only. Board data only via the HTTP API + TanStack Query.
  Edge middleware verifies the JWT for redirects only. Components never import Prisma or services.
- Responses `{"data"}` / `{"error":{"code","message","details?"}}`; 200/201/204/400/401/403/404/409.
  Zod `.strict()` inputs (no mass assignment); generic login errors.
- Ordering: Int positions, gap 1024, midpoint insert, renumber column in the same `$transaction`; neighbours must
  be in the target column and not archived (else 400); restore → column end. Due dates `YYYY-MM-DD` (UTC midnight),
  overdue in viewer's local date. FKs `Restrict`; users are deactivated, never deleted.

## Security
bcryptjs; jose HS256 JWT cookie `fb_session` (httpOnly, SameSite=Lax, `Secure` only if `COOKIE_SECURE=true`, 7 d).
Archive/restore: creator, assignee or admin. Never read or edit env files except `.env.example`. Test data only;
removals leave `[REDACTED: reason]`.

## Ownership (one working tree)
| Owner | May edit |
|---|---|
| main session | package.json, lockfile, configs, `prisma/*`, `src/lib/*`, `src/middleware.ts`, `src/modules/*/{schemas,dto}.ts`, `src/modules/auth/**`, `src/app/api/auth/**`, `specs/`, `scripts/`, docs, `.claude/` |
| backend-engineer | `src/modules/{tasks,comments,users}/service.ts`, `src/app/api/**` (not auth), `tests/unit/**` |
| frontend-engineer | `src/components/**`, `src/app/(auth)/**`, `src/app/(dashboard)/**` |
| qa-engineer | `tests/e2e/**`, `playwright.config.ts` |
| security-reviewer | read-only |
Subagents: never install packages, start servers or commit; fix type errors only in owned paths, report the rest;
stop and report if the contract seems wrong.

## Testing, runs and cost
- Vitest: service tests on a separate test DB, files non-parallel. Playwright: own `e2e.db` reseeded by webServer;
  `data-testid`s from `specs/api.md`; move via keyboard drag or Status select.
- Every test/build/install output → `ai/runs/<timestamp>-<name>.txt`; read only the summary / last ~30 lines.
  Agents run only tests for their changed files; the full suite runs once per stage. Two failed attempts at the
  same fix → stop and report. Never claim a test passed unless it ran.
- No browser/screenshots by the model; no web search/fetch unless an install/build fails on a version.
- Never read `ai/sessions/**`, `*.jsonl`, `package-lock.json`, `node_modules/**`, `.next/**`; transcripts are
  processed only by `scripts/export-logs.mjs`.

## Logging
One commit per stage, then a WORKLOG row (start, end, commit, usage). Log every model/effort change and subagent
launch. Don't invent metrics; mark estimates; "not available" where a tool gives no number.
