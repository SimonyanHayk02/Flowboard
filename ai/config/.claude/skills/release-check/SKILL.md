---
name: release-check
description: Build the Flowboard submission ZIP and prove it works from a clean unzip — runs scripts/release-check.sh (pack via git archive, unzip to a temp dir, README one-command start, login page check, personal-data search of the ZIP). Use at the packaging stage or when asked to check the release.
---
# release-check

1. Make sure everything to ship is committed (`git status` clean) — the ZIP is built from `git archive HEAD`.
2. Run `bash scripts/release-check.sh 2>&1 | tee ai/runs/$(date +%Y-%m-%dT%H%M%S)-release-check.txt` (takes a few minutes: npm ci + build).
3. Report: ZIP path and size, file count, quickstart result, HTTP status of `/login`, personal-data search result (any hit is a blocker: redact, commit, rerun).
