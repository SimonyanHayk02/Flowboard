#!/usr/bin/env bash
# Build the submission ZIP from the committed tree only (ignored/untracked files cannot get in).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist
OUT="dist/flowboard-$(git rev-parse --short HEAD).zip"
git archive --format=zip --prefix=flowboard/ -o "$OUT" HEAD
echo "$OUT"
