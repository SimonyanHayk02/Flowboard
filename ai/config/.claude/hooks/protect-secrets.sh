#!/usr/bin/env bash
# PreToolUse hook: blocks tool calls that touch secret files or write secret-looking values.
# Input: hook JSON on stdin (tool_name, tool_input). Exit 2 = block; stderr is shown to Claude.
# Allowed: .env.example. Blocked: other .env* files, *.pem / *.key / id_rsa, and key/token patterns in written content.
input="$(cat)"
HOOK_INPUT="$input" node -e '
const j = JSON.parse(process.env.HOOK_INPUT || "{}");
const ti = j.tool_input || {};
const targets = [ti.file_path, ti.path, ti.notebook_path, ti.pattern, ti.glob, ti.command].filter(Boolean).join("\n");
const content = [ti.content, ti.new_string, ...(Array.isArray(ti.edits) ? ti.edits.map(e => e.new_string) : [])].filter(Boolean).join("\n");
const envFile = /(^|[\s\/"'"'"'=:<>(])\.env(?!\.example\b)(\.[\w.-]+)?(?=$|[\s"'"'"';|&)>*\/])/m;
const keyFile = /(\.pem|\.key|\bid_rsa|\bid_ed25519)(\b|$)/m;
const secret = /(sk-ant-[A-Za-z0-9_-]{10,}|\b(ghp|gho|github_pat)_[A-Za-z0-9_]{20,}|\bAKIA[0-9A-Z]{16}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
// Context-cost guard: transcripts, lockfile and build/dependency dirs are processed by scripts only, never read into context.
const bulky = /(ai\/sessions\/|\.jsonl\b|package-lock\.json|node_modules\/|\.next\/)/;
const readerCmd = /\b(cat|head|tail|less|more|grep|rg|sed|awk|jq|bat)\b[^|;&]*(ai\/sessions\/|\.jsonl\b|package-lock\.json|node_modules\/|\.next\/)/;
let why = null;
if (["Read", "Grep", "Glob"].includes(j.tool_name) && bulky.test([ti.file_path, ti.path, ti.pattern, ti.glob].filter(Boolean).join("\n"))) why = "reading transcripts/lockfile/node_modules/.next into context (process them with scripts instead)";
else if (j.tool_name === "Bash" && readerCmd.test(ti.command || "")) why = "reading transcripts/lockfile/node_modules/.next into context (process them with scripts instead)";
else if (envFile.test(targets)) why = "access to a .env file (only .env.example is allowed)";
else if (keyFile.test(targets)) why = "access to a key/certificate file";
else if (secret.test(content) || secret.test(ti.command || "")) why = "content looks like a real secret (key/token)";
if (why) { console.error("protect-secrets: blocked " + (j.tool_name || "tool") + ": " + why + ". Use .env.example and test values."); process.exit(2); }
'
