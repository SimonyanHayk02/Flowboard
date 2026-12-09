# Subagent runs

Derived from subagent transcripts (`<session>/subagents/agent-*.jsonl` + `.meta.json`): start = first entry, end = last entry. "Parallel with" = runs whose time ranges overlap.

| # | Agent type | Task | Model | Start | End | Min | Parallel with |
|---|---|---|---|---|---|---:|---|
| 1 | qa-engineer | Write Playwright e2e scenarios | claude-haiku-5-5 | 2026-12-09T19:33:26.607Z | 2026-12-09T19:34:11.616Z | 0.8 | #2 backend-engineer, #3 frontend-engineer |
| 2 | backend-engineer | Build tasks/comments/users API | claude-sonnet-5-5 | 2026-12-09T19:33:27.023Z | 2026-12-09T19:34:49.176Z | 1.4 | #1 qa-engineer, #3 frontend-engineer |
| 3 | frontend-engineer | Build board, dialog, admin UI | claude-sonnet-5-5 | 2026-12-09T19:33:27.026Z | 2026-12-09T19:36:51.949Z | 3.4 | #1 qa-engineer, #2 backend-engineer |
| 4 | qa-engineer | Run full Vitest and e2e suites | claude-haiku-5-5 | 2026-12-09T19:48:27.904Z | 2026-12-09T19:49:02.258Z | 0.6 | #5 security-reviewer |
| 5 | security-reviewer | One-pass security review of diff | claude-opus-5-5 | 2026-12-09T19:48:27.915Z | 2026-12-09T19:50:02.160Z | 1.6 | #4 qa-engineer |

Effort per agent is set in `.claude/agents/*.md` frontmatter; transcripts do not record the effective effort per run.
