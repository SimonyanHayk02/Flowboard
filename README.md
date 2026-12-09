# Flowboard

A small team task tracker: one board with four fixed columns (Backlog, To do, In progress, Done), drag-and-drop
tasks with assignees, date-only due dates and comments, archive/restore, and an admin page for users and roles.
Built as a timed (4-hour) assignment with Claude Code; the process log is in [WORKLOG.md](WORKLOG.md) and every
prompt is in [PROMPTS.md](PROMPTS.md).

## Quick start

Prerequisite: **Node.js 20 or newer** (with npm). Nothing else — the database is a local SQLite file.

```bash
npm run quickstart
```

Then open **http://localhost:3000**.

`quickstart` = `npm ci` → `node scripts/setup.mjs` (creates the local env file from `.env.example` with a random
`SESSION_SECRET`, runs `prisma generate`, `prisma migrate deploy` and the idempotent seed) → `next build` → `next start`.
It does not download Playwright browsers.

Different port:

```bash
PORT=3001 npm run quickstart
```

Settings live in `.env.example` (copied once to the local env file): `DATABASE_URL`, `SESSION_SECRET`,
`COOKIE_SECURE=false` (set `true` only behind HTTPS), `SHOW_DEMO_ACCOUNTS=true` (lists the test accounts on the login page).

## Test accounts (seed data only)

| Email | Password | Role | Note |
|---|---|---|---|
| admin@flowboard.test | admin1234 | Admin | |
| mila@flowboard.test | member1234 | Member | |
| tom@flowboard.test | member1234 | Member | |
| olga@flowboard.test | member1234 | Member | **inactive** — login is rejected |

The seed has 12 game-studio tasks across all columns (some overdue, one archived, one assigned to inactive Olga) and a
few comments.

## Manual checks

**As a member (mila@flowboard.test)**
1. Log in → four columns; red due-date badges on overdue tasks; an "inactive" badge on Olga's task.
2. Type a title into a column's quick-add box and press Enter → the card appears at the bottom of that column.
3. Drag a card to another column (mouse; long-press on touch; keyboard: Tab to the card, Space, arrows, Space) → it
   stays there after a reload.
4. Open a card → change Status, assignee (Olga is not offered), due date, description → Save → toast.
5. Add a comment → it appears in the list. Archive → the card leaves the board → "Archived" toggle → Restore → it
   returns at the end of its column.
6. Try to archive a task you neither created nor are assigned to → error toast (403).
7. Type part of a task title or description into "Search tasks" → after a moment only matching cards remain; Clear
   brings everything back. While filtered, cards can't be dragged (a hint says so); the Status field still moves them.
8. Click "My tasks" → only tasks assigned to you remain; click again to show all.
9. Open `/admin` → redirected to the board; no Admin link in the header.

**As the admin (admin@flowboard.test)**
1. `/admin` → users table. Create a user; change a member's role; deactivate a user → that user can no longer log in.
2. Try to demote or deactivate yourself → error toast (409). The last active admin cannot be demoted/deactivated.

**Phone width (~375 px)**: columns scroll horizontally with snapping; the dialog and the admin table remain usable.

## Structure

```
src/
  app/
    (auth)/login/           login page (Server Component guard + client form)
    (dashboard)/board|admin Server Components: auth check only, pass the user down
    api/**/route.ts         thin handlers: same-origin + JSON check, getAuthContext(), Zod parse, one service call
  modules/<auth|tasks|comments|users>/
    schemas.ts              Zod .strict() input schemas (no mass assignment)
    dto.ts                  response types + pure mappers (no Prisma; the UI uses `import type`)
    service.ts              business rules + all authorization (via src/lib/permissions.ts)
  lib/                      db (Prisma), jwt (edge-safe), session (cookie + DB re-check), permissions, errors, http
  middleware.ts             Edge: verifies the JWT signature for page redirects only
  components/               board (dnd-kit), task dialog, admin users, API client + TanStack Query hooks, shadcn/ui
prisma/                     schema, migration, idempotent seed
specs/api.md                frozen API + data-testid contract (endpoints, DTOs, status/error codes, permissions)
tests/unit/                 Vitest service tests (separate prisma/test.db)
tests/e2e/                  Playwright member + admin flows (own prisma/e2e.db, reseeded per run)
scripts/                    setup, e2e server, smoke test, screenshots, log export, pack/release check
ai/                         runs/ (every test/build output), sessions/ (exported transcripts), config/, token usage
```

Stack: Next.js 16 (App Router, TypeScript strict), Prisma 6 + SQLite, bcryptjs, jose (HS256 JWT in an httpOnly
`SameSite=Lax` cookie, 7 days), Zod, TanStack Query, dnd-kit, Tailwind + shadcn/ui, Vitest, Playwright.

Key rules: inactive users are rejected at login and on every request (the DB is re-checked per request); members get
403 on `/api/admin/*`; demoting/deactivating yourself or the last active admin → 409; assigning an inactive user → 409;
no response ever contains `passwordHash`; task order uses integer positions (gap 1024, midpoint insert, column
renumbered in the same transaction when no gap is left).

## Tests

```bash
npm run typecheck     # tsc --noEmit
npm run lint          # eslint
npm run test:unit     # Vitest service tests on prisma/test.db
npm run test:e2e      # installs Chromium, builds, runs Playwright (own server on :3100, fresh e2e.db)
bash scripts/smoke.sh # two-role curl smoke test against a running app (default http://localhost:3000)
npm run screenshots   # regenerates docs/screenshots from a running app (read-only)
```

Actual results (full outputs in [ai/runs/](ai/runs/)):

| Check | Result | Output |
|---|---|---|
| Typecheck (`tsc --noEmit`) | exit 0 | `ai/runs/2026-12-10T003638-polish-typecheck.txt` |
| Lint (`eslint`) | exit 0 | `ai/runs/2026-12-10T003638-polish-lint.txt` |
| Unit (Vitest) | **23 passed / 0 failed** (4 files; incl. stable ordering and `?q=` / `?assigneeId=`) | `ai/runs/2026-12-10T003638-polish-unit.txt` |
| Build (`next build`) | exit 0 | `ai/runs/2026-12-10T003638-polish-build.txt` |
| Curl smoke, both roles (`scripts/smoke.sh`) | **27 passed / 0 failed** | `ai/runs/2026-12-10T003638-polish-smoke.txt` |
| E2E (Playwright, member + admin flows) | **3 passed / 0 failed** | `ai/runs/2026-12-10T003638-polish-e2e.txt` |
| `npm run quickstart` from a clean unzip (`scripts/release-check.sh`) | clean unzip → `npm run quickstart` → this run's own server prints "✓ Ready" → `GET /login` **200**; personal-data search clean. Last run before this commit: `ai/runs/2026-12-10T003031-release-check-release2.txt`; the run on the final commit writes `ai/runs/2026-12-10T0037-release-check-final-polish.txt` (created after the commit, so it is not inside the ZIP) | see left |

Earlier runs, including the failures that were then fixed (an e2e race, a smoke-script bug, lint picking up generated
reports), are also in `ai/runs/` and described in WORKLOG "Fixed after review".

## Screenshots

Generated by `npm run screenshots` (`scripts/screenshots.mjs`, Playwright, read-only, seeded `@flowboard.test`
accounts only). Current set: the redesigned UI, taken on 2026-12-10 against a freshly seeded production server
(`BASE_URL=http://localhost:3100`, started by `scripts/e2e-server.mjs`); run output `ai/runs/2026-12-10T004440-screenshots-new-ui-2.txt`.

| | |
|---|---|
| Board (desktop, member) | ![Board, desktop](docs/screenshots/01-board-desktop.png) |
| Task dialog (seeded task with comments) | ![Task dialog](docs/screenshots/02-task-dialog.png) |
| Board (phone, 390×844) | ![Board, mobile](docs/screenshots/03-board-mobile.png) |
| Admin users | ![Admin users](docs/screenshots/04-admin-users.png) |
| Login with demo accounts | ![Login](docs/screenshots/05-login.png) |
| "My tasks" filter (drag disabled while filtered) | !["My tasks" filter](docs/screenshots/06-board-my-tasks.png) |

## Known limitations

- Fixed columns and a single board (no column editing, no multiple boards).
- No real-time sync: concurrent edits are last-write-wins; other users see changes on refetch (window focus / actions).
- No password recovery, no login rate limiting, no attachments, no comment editing/deletion.
- SQLite only (single file, single server instance).
- Next 16 prints a deprecation notice for `middleware.ts` (renamed "proxy" upstream); it works as written.
- Version deviations: vitest ^3 and eslint ^9 (newer majors failed to install with npm 9/10, see WORKLOG).

Accepted after the security review (see WORKLOG): sessions are not revoked on password change or logout until the
7-day JWT expires (deactivation does revoke, via the per-request DB check); the inactive-assignee check is not in the
same transaction as the write (narrow race, last-write-wins). Request bodies are capped at 64 KB.

## Docs and logs

- [specs/api.md](specs/api.md) — API and UI test-id contract · [CLAUDE.md](CLAUDE.md) — rules given to Claude Code
- [WORKLOG.md](WORKLOG.md) — timeline, stages, models/effort, subagents, review findings, tokens and cost
- [PROMPTS.md](PROMPTS.md) — all prompts (redacted) · [ai/](ai/) — run outputs, exported sessions, config copy
