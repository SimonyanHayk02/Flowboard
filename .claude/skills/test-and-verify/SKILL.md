---
name: test-and-verify
description: Run Flowboard's verification suite (typecheck, lint, Vitest; plus Playwright e2e when asked), save every full output under ai/runs/ with a timestamped filename, and report pass/fail counts from the tail only. Use at the end of each stage, before accepting an agent's work, and whenever asked to verify.
---
# test-and-verify

Full output goes to a file; only the last ~30 lines enter context. Run every step even if an earlier one fails.
Never report a step as passed unless it ran; quote the tail of the saved file. No retry loops: after two failed
attempts at the same fix, stop and report.

```bash
TS=$(date +%Y-%m-%dT%H%M%S)
run(){ local name=$1; shift; "$@" > ai/runs/$TS-$name.txt 2>&1; local c=$?; echo "exit=$c" >> ai/runs/$TS-$name.txt; echo "== $name exit=$c (ai/runs/$TS-$name.txt)"; tail -30 ai/runs/$TS-$name.txt; }
run typecheck npx tsc --noEmit
run lint      npm run lint
run unit      npm run test:unit
# only when e2e is asked for (first run installs Playwright browsers):
run e2e       npm run test:e2e
```

Scope: during the build, agents run only the tests for their own changed files (`npx vitest run <files>`);
this full suite runs once at the end of each stage.

Report a table: step | exit code | passed | failed | skipped | output file. Quote failing test names and the first
error lines from the tail. Add the run file names to the WORKLOG stage row.
