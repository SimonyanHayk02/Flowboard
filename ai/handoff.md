# Handoff — Flowboard (written at gate 1)

**Update 23:16:** the 4 project agents and 2 skills became available in the original session after all, so this file
is now the fallback for continuing in a fresh session when the context grows large (cost rule 7), not a required switch.
The cost-discipline rules are in CLAUDE.md "Testing, runs and cost" and WORKLOG "Price/quality routing".

**Original reason (23:14):** project subagents in `.claude/agents/` were written mid-session and are **not loaded** in session
`8117d483-1586-4c25-9cbf-0f4b8314248c` (Agent tool: "Agent type 'backend-engineer' not found"). The PreToolUse
hook **is** live there. ~~Project skills (`.claude/skills/`) are also expected to load only in a new session.~~ **Correction (23:20, session 2):** wrong — the skills were already available in session 1 by 23:16 and are available in session 2; no new session is needed for skills.
A fresh Claude Code session in the Flowboard project folder continues from here.

## Read first
1. `CLAUDE.md` — requirements, architecture, ownership, rules (frozen decisions).
2. `WORKLOG.md` — timeline, review decisions table, logging rules.
3. This file.

## Clock
Start 2026-12-09 22:58:36 +04. Hard deadline 2026-12-10 02:58:36 +04. Stop features at 02:45.

## Done
- Stage 0: logging skeleton, `scripts/export-logs.mjs` (redaction, `--extra/--since`, subagent table) — tested.
- Plan review: 23 points accepted (see WORKLOG "Plan review").
- Stage 1 (preparation): `CLAUDE.md`, `.claude/settings.json` (permissions + protect-secrets hook, tested 10/10 cases
  and live), `.claude/agents/{backend-engineer,frontend-engineer,qa-engineer,security-reviewer}.md`,
  `.claude/skills/{test-and-verify,release-check}`, `scripts/{pack.sh,release-check.sh}`.

## Next (after gate 1 approval)
1. In the new session: confirm agents (`backend-engineer` etc.) and skills are listed; log the switch in WORKLOG.
2. **Foundation 23:30–00:05** (main session owns all of it):
   - Scaffold Next.js (TS strict, App Router, Tailwind, ESLint, `src/`), pin majors; deps: prisma@6 (>=6.2) +
     @prisma/client@6, bcryptjs, jose, zod, @tanstack/react-query, @dnd-kit/{core,sortable,utilities}, shadcn
     (non-interactive `-d`, only needed components), vitest, @playwright/test. Commit `package-lock.json`.
     `engines.node >=20`, `.nvmrc` = 20.
   - `prisma/schema.prisma` (User/Task/Comment per CLAUDE.md, enums, indexes, Restrict FKs), migration, idempotent
     `seed.ts` with game-studio data (1 admin, 2 members, 1 inactive; ~12 tasks e.g. "Balance fuel consumption on
     level 3", "Fix crash on Android 12 after ad", "Localize store page (RU/EN)", "Prepare build for TestFlight",
     "Profile frame drops on low-end devices"; some overdue, one archived, some comments). Emails `@flowboard.test`.
   - `src/lib/{db,session,permissions,errors,http}.ts`, `src/middleware.ts`, `modules/*/schemas.ts`, `modules/*/dto.ts`.
   - Auth end-to-end: `/api/auth/{login,logout,me}`, `getAuthContext()` with DB re-check, login page stub.
   - `.env.example` (DATABASE_URL, SESSION_SECRET placeholder, COOKIE_SECURE=false, SHOW_DEMO_ACCOUNTS=true, PORT),
     `scripts/setup.mjs` (creates the env file from the example with a random secret, prisma generate, migrate deploy,
     seed), `npm run quickstart` = npm ci → setup → build → start. Verify on the skeleton.
   - `specs/api.md`: per endpoint request schema, response DTO, status codes + UI data-testid contract. **Freeze.**
3. Parallel build 00:05–01:05: backend-engineer + frontend-engineer + qa-engineer (write phase). Commit per agent.
4. Integration + smoke 01:05–01:35 → gate 2 (author clicks through).
5. Verification 01:40–02:05 (test-and-verify, e2e, security-reviewer in parallel) → fixes.
6. Docs 02:05–02:25: README, WORKLOG, `export-logs.mjs` (author gives PRICING + advisory `--extra/--since`).
7. release-check + ZIP 02:25–02:35.

## Known quirks
- protect-secrets is conservative for Bash: any command text naming a dot-env file (even inside a heredoc of prose)
  is blocked. Write prose with the Write/Edit tools; setup.mjs handles the env file without naming it on the command line.

## Open issues
- WORKLOG: main-session effort and access method still placeholders (author to provide).
- PRICING in export-logs.mjs: author provides at docs stage.
- Advisory transcript path and start time: author provides at docs stage.
- Export at the end must include **both** sessions (same transcripts dir; the script picks up all `.jsonl`).
