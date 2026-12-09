#!/usr/bin/env node
// Export Claude Code session transcripts for this project. No dependencies.
//
// Usage: node scripts/export-logs.mjs <transcripts-dir> [--out <project-root>]
//                                     [--extra <advisory.jsonl> --since <ISO time>]
//   <transcripts-dir>  e.g. ~/.claude/projects/-Users-<user>-Desktop-Flowboard
//   --extra/--since    prompts from a separate (advisory) chat, only those at/after --since,
//                      listed under their own heading in PROMPTS.md
//
// Redaction: every output (raw .jsonl copies included) passes through redact():
//   home dir, OS username in paths, emails outside the allowlist, common secret formats,
//   plus optional local regexes from `.redact.local` (git-ignored; one per line: `regex => reason`).
//   Each removal leaves `[REDACTED: reason]`.
//
// Produces (relative to project root):
//   ai/sessions/<id>.jsonl, ai/sessions/subagents/<sid>/agent-*.jsonl   raw copies
//   ai/sessions/<id>.md, ai/sessions/subagents/<sid>/agent-*.md         readable transcripts
//   PROMPTS.md            every user-typed prompt, chronological, verbatim
//   ai/token-usage.md     token sums per model + API-equivalent cost ESTIMATE
//   ai/subagents.md       subagent runs: type, model, start/end, duration, which overlapped

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
if (!args[0]) {
  console.error('Usage: node scripts/export-logs.mjs <transcripts-dir> [--out <project-root>]');
  process.exit(1);
}
const srcDir = path.resolve(args[0].replace(/^~/, process.env.HOME));
const outIdx = args.indexOf('--out');
const root = outIdx > -1
  ? path.resolve(args[outIdx + 1])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sessOut = path.join(root, 'ai', 'sessions');
const argOf = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : undefined; };
const extraFile = argOf('--extra');
const extraSince = argOf('--since');
if (extraFile && !extraSince) { console.error('--extra requires --since <ISO time>'); process.exit(1); }

// ---------- redaction ----------
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HOME = os.homedir();
const USER = os.userInfo().username;
// Author's own address stays visible (author's instruction, stage 6); every other non-test address is redacted.
const EMAIL_ALLOW = /(@(example\.(com|org)|flowboard\.test|anthropic\.com|users\.noreply\.github\.com)|^hayk\.simonyan\.2002@gmail\.com)$/i;
const RULES = [
  [new RegExp(esc(HOME), 'g'), 'home dir'],
  [new RegExp(`-Users-${esc(USER)}-`, 'g'), 'username', '-Users-[REDACTED: username]-'],
  [new RegExp(`\\b${esc(USER)}\\b`, 'g'), 'username'],
  [/\bsk-ant-[A-Za-z0-9_-]{10,}/g, 'API key'],
  [/\b(ghp|gho|github_pat)_[A-Za-z0-9_]{20,}/g, 'token'],
  [/\bAKIA[0-9A-Z]{16}\b/g, 'AWS key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, 'private key'],
];
const localRules = path.join(root, '.redact.local');
if (fs.existsSync(localRules)) {
  const lines = fs.readFileSync(localRules, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const [raw, reason = 'personal data'] = line.split('=>').map((x) => x.trim());
    // Rules are always case-insensitive; accept (and drop) a PCRE-style leading (?i), which JS regexes reject.
    const re = raw.replace(/^\(\?i\)/, '');
    try {
      RULES.push([new RegExp(re, 'gi'), reason]);
    } catch {
      // Never echo the pattern itself: it is personal data.
      console.error(`.redact.local line ${i + 1}: invalid regular expression (pattern not shown)`);
      process.exit(1);
    }
  });
}
const redactStats = {};
function redact(text) {
  let t = text;
  for (const [re, reason, repl] of RULES) {
    t = t.replace(re, () => { redactStats[reason] = (redactStats[reason] || 0) + 1; return repl || `[REDACTED: ${reason}]`; });
  }
  t = t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => {
    if (EMAIL_ALLOW.test(m)) return m;
    redactStats.email = (redactStats.email || 0) + 1;
    return '[REDACTED: email]';
  });
  return t;
}
const write = (f, text) => fs.writeFileSync(f, redact(text));
const copyRedacted = (from, to) => write(to, fs.readFileSync(from, 'utf8'));

// USD per million tokens — ESTIMATE (API-equivalent list price, not the actual bill).
// Source: https://platform.claude.com/docs/en/about-claude/pricing (accessed 2026-12-09), provided by the author:
// Claude API first-party, standard/global, no fast mode, no batch.
// cacheWrite = 5-minute cache write price; cacheWrite1h = 1-hour cache write price.
// Tiered models are priced PER REQUEST by prompt length: prompt = input + cache read + cache writes.
const PRICING = {
  'claude-opus-5-5': { input: 4.00, cacheWrite: 5.00, cacheWrite1h: 8.00, cacheRead: 0.20, output: 20.00 },
  'claude-sonnet-5-5': { input: 2.00, cacheWrite: 2.50, cacheWrite1h: 4.00, cacheRead: 0.10, output: 10.00 },
  'claude-haiku-5-5': {
    tiers: [
      { maxPrompt: 100_000, input: 0.10, cacheWrite: 0.125, cacheWrite1h: 0.20, cacheRead: 0.01, output: 0.50 },
      { maxPrompt: Infinity, input: 0.50, cacheWrite: 0.625, cacheWrite1h: 1.00, cacheRead: 0.05, output: 2.50 },
    ],
  },
};
const PRICING_SOURCE = 'https://platform.claude.com/docs/en/about-claude/pricing (accessed 2026-12-09)';

/** Cost of one API message. Returns { cost, assumed5m, tier } or null if the model has no price. */
function messageCost(model, u) {
  const entry = PRICING[model];
  if (!entry) return null;
  const input = u.input_tokens || 0, output = u.output_tokens || 0, read = u.cache_read_input_tokens || 0;
  const created = u.cache_creation_input_tokens || 0;
  const hasSplit = u.cache_creation && (u.cache_creation.ephemeral_5m_input_tokens != null || u.cache_creation.ephemeral_1h_input_tokens != null);
  const w1h = hasSplit ? (u.cache_creation.ephemeral_1h_input_tokens || 0) : 0;
  const w5 = hasSplit ? (u.cache_creation.ephemeral_5m_input_tokens || 0) : created; // no split → 5m price (assumption)
  const prompt = input + read + created;
  let p = entry, tier = null;
  if (entry.tiers) { const i = entry.tiers.findIndex((t) => prompt <= t.maxPrompt); p = entry.tiers[i]; tier = i; }
  const cost = (input * p.input + output * p.output + read * p.cacheRead + w5 * p.cacheWrite + w1h * p.cacheWrite1h) / 1e6;
  return { cost, assumed5m: !hasSplit && created > 0 ? created : 0, tier };
}

// ---------- discovery ----------
function findTranscripts(dir) {
  const main = [];
  const sub = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isFile() && e.name.endsWith('.jsonl')) main.push(p);
    if (e.isDirectory()) {
      const sd = path.join(p, 'subagents');
      if (fs.existsSync(sd)) {
        for (const f of fs.readdirSync(sd)) if (f.endsWith('.jsonl')) sub.push({ sid: e.name, file: path.join(sd, f) });
      }
    }
  }
  return { main, sub };
}

function readJsonl(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* skip partial line */ }
  }
  return out;
}

// ---------- classification ----------
const SYSTEM_PREFIXES = ['<local-command-stdout>', '<local-command-stderr>', '<system-reminder>', '<command-message>', 'Caveat:', '[Request interrupted'];

function userText(o) {
  // Returns verbatim text of a human-typed prompt, or null.
  if (o.type !== 'user' || o.isMeta || o.isSidechain || o.toolUseResult) return null;
  if (o.origin && o.origin.kind && o.origin.kind !== 'human') return null;
  const c = o.message?.content;
  let text;
  if (typeof c === 'string') text = c;
  else if (Array.isArray(c)) {
    if (c.some((b) => b.type === 'tool_result')) return null;
    const parts = c.filter((b) => b.type === 'text').map((b) => b.text);
    if (!parts.length) return null;
    text = parts.join('\n');
  } else return null;
  const t = text.trimStart();
  if (SYSTEM_PREFIXES.some((p) => t.startsWith(p))) return null;
  return text;
}

function attachmentsOf(o) {
  const c = o.message?.content;
  if (!Array.isArray(c)) return [];
  return c.filter((b) => b.type !== 'text').map((b) => b.type + (b.source?.media_type ? ` (${b.source.media_type})` : ''));
}

// ---------- readable transcript ----------
function fence(s) {
  const ticks = (s.match(/`{3,}/g) || []).reduce((m, x) => Math.max(m, x.length + 1), 3);
  return '`'.repeat(ticks);
}
function block(s, max = 4000, lang = '') {
  let t = typeof s === 'string' ? s : JSON.stringify(s, null, 2);
  if (t.length > max) t = t.slice(0, max) + `\n… [truncated ${t.length - max} chars]`;
  const f = fence(t); // longer than any backtick run inside, so the content stays verbatim and cannot close it
  return `${f}${lang}\n${t}\n${f}\n`;
}

function renderMd(entries, title) {
  const lines = [`# ${title}\n`];
  const seenMsg = new Set();
  for (const o of entries) {
    const ts = o.timestamp || '';
    if (o.type === 'user') {
      const typed = userText(o);
      const c = o.message?.content;
      if (typed != null) {
        lines.push(`## 🧑 User — ${ts}\n`, block(typed, Infinity));
      } else if (Array.isArray(c)) {
        for (const b of c) {
          if (b.type === 'tool_result') {
            const content = Array.isArray(b.content) ? b.content.map((x) => x.text ?? `[${x.type}]`).join('\n') : b.content;
            lines.push(`### ↩ Tool result — ${ts}${b.is_error ? ' (error)' : ''}\n`, block(content ?? ''));
          } else if (b.type === 'text') {
            lines.push(`### ⚙ ${o.isSidechain ? 'Prompt (from parent agent)' : 'System/meta user message'} — ${ts}\n`, block(b.text));
          }
        }
      } else if (typeof c === 'string') {
        lines.push(`### ⚙ ${o.isSidechain ? 'Prompt (from parent agent)' : 'System/meta user message'} — ${ts}\n`, block(c));
      }
    } else if (o.type === 'assistant') {
      const m = o.message || {};
      const head = !seenMsg.has(m.id);
      seenMsg.add(m.id);
      if (head) lines.push(`## 🤖 Assistant (${m.model || '?'}) — ${ts}\n`);
      for (const b of m.content || []) {
        if (b.type === 'text') lines.push(b.text + '\n');
        else if (b.type === 'thinking') lines.push(`<details><summary>thinking</summary>\n\n${block(b.thinking || '')}</details>\n`);
        else if (b.type === 'tool_use') lines.push(`**Tool call:** \`${b.name}\`\n`, block(b.input));
      }
    }
  }
  return lines.join('\n');
}

// ---------- usage ----------
function addUsage(acc, entries) {
  // An assistant message is split over several lines sharing message.id; count its usage once (last copy wins).
  const byId = new Map();
  for (const o of entries) {
    if (o.type !== 'assistant' || !o.message?.usage) continue;
    const id = o.message.id || o.uuid;
    byId.set(id, o.message);
  }
  for (const m of byId.values()) {
    const model = m.model || 'unknown';
    if (model === '<synthetic>') continue;
    const u = m.usage;
    const a = (acc[model] ||= { messages: 0, input: 0, output: 0, cacheRead: 0, cacheCreation: 0, cacheCreation5m: 0, cacheCreation1h: 0, cost: 0, priced: true, assumed5m: 0, highTier: 0 });
    a.messages++;
    a.input += u.input_tokens || 0;
    a.output += u.output_tokens || 0;
    a.cacheRead += u.cache_read_input_tokens || 0;
    a.cacheCreation += u.cache_creation_input_tokens || 0;
    a.cacheCreation5m += u.cache_creation?.ephemeral_5m_input_tokens || 0;
    a.cacheCreation1h += u.cache_creation?.ephemeral_1h_input_tokens || 0;
    const mc = messageCost(model, u);
    if (!mc) a.priced = false;
    else { a.cost += mc.cost; a.assumed5m += mc.assumed5m; if (mc.tier === 1) a.highTier++; }
  }
}

// ---------- main ----------
const { main, sub } = findTranscripts(srcDir);
if (!main.length) { console.error(`No .jsonl transcripts in ${srcDir}`); process.exit(1); }
fs.mkdirSync(sessOut, { recursive: true });

const prompts = [];
const usageAll = {};
const usageBySession = {};
const sessionMeta = [];
const subRuns = [];

for (const file of main) {
  const id = path.basename(file, '.jsonl');
  const entries = readJsonl(file);
  copyRedacted(file, path.join(sessOut, `${id}.jsonl`));
  const title = entries.filter((o) => o.type === 'custom-title').map((o) => o.customTitle || o.title).filter(Boolean).pop();
  write(path.join(sessOut, `${id}.md`), renderMd(entries, `Session ${id}${title ? ` — ${title}` : ''}`));

  // model in effect for a prompt = the model of the next assistant reply
  for (let i = 0; i < entries.length; i++) {
    const text = userText(entries[i]);
    if (text == null) continue;
    const o = entries[i];
    const next = entries.slice(i + 1).find((x) => x.type === 'assistant' && x.message?.model && x.message.model !== '<synthetic>');
    prompts.push({
      ts: o.timestamp, sessionId: o.sessionId || id, model: next?.message.model || 'unknown',
      tool: `Claude Code (${o.entrypoint || 'unknown'}${o.version ? ` v${o.version}` : ''})`,
      permissionMode: o.permissionMode, attachments: attachmentsOf(o), text,
    });
  }
  usageBySession[id] = {};
  addUsage(usageAll, entries);
  addUsage(usageBySession[id], entries);
  const ts = entries.map((o) => o.timestamp).filter(Boolean).sort();
  sessionMeta.push({ id, title, first: ts[0], last: ts.at(-1), lines: entries.length });
}

for (const { sid, file } of sub) {
  const dest = path.join(sessOut, 'subagents', sid);
  fs.mkdirSync(dest, { recursive: true });
  const base = path.basename(file, '.jsonl');
  copyRedacted(file, path.join(dest, `${base}.jsonl`));
  for (const ext of ['.meta.json']) {
    const side = file.replace(/\.jsonl$/, ext);
    if (fs.existsSync(side)) copyRedacted(side, path.join(dest, base + ext));
  }
  const entries = readJsonl(file);
  write(path.join(dest, `${base}.md`), renderMd(entries, `Subagent ${base} (parent session ${sid})`));
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8')); } catch {}
  const tss = entries.map((o) => o.timestamp).filter(Boolean).sort();
  const models = [...new Set(entries.filter((o) => o.type === 'assistant').map((o) => o.message?.model).filter((m) => m && m !== '<synthetic>'))];
  subRuns.push({ sid, base, type: meta.agentType || '?', description: meta.description || '', model: models.join(', ') || meta.model || '?', start: tss[0], end: tss.at(-1) });
  const key = `${sid} › ${base}`;
  usageBySession[key] = {};
  addUsage(usageAll, entries);
  addUsage(usageBySession[key], entries);
}

// advisory (extra) session
const extraPrompts = [];
if (extraFile) {
  const since = new Date(extraSince).getTime();
  const ex = readJsonl(path.resolve(extraFile.replace(/^~/, HOME)));
  for (const o of ex) {
    let text = userText(o);
    if (text == null && (o.role === 'user' || o.sender === 'human')) {
      text = typeof o.content === 'string' ? o.content : o.text ?? (Array.isArray(o.content) ? o.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n') : null);
    }
    const ts = o.timestamp || o.created_at || o.createdAt;
    if (text == null || !ts || new Date(ts).getTime() < since) continue;
    const next = ex.slice(ex.indexOf(o) + 1).find((x) => x.type === 'assistant' && x.message?.model);
    extraPrompts.push({ ts, sessionId: o.sessionId || o.conversation_id || path.basename(extraFile), model: next?.message.model || o.model || 'not available in export', text });
  }
  const adv = path.join(sessOut, 'advisory');
  fs.mkdirSync(adv, { recursive: true });
  // Only entries at/after --since are copied: the advisory chat's earlier part contains personal data and is never exported.
  const kept = ex.filter((o) => {
    const t = o.timestamp || o.created_at || o.createdAt;
    return t && new Date(t).getTime() >= since;
  });
  write(path.join(adv, path.basename(extraFile)), kept.map((o) => JSON.stringify(o)).join('\n') + (kept.length ? '\n' : ''));
  console.log(`Advisory transcript: kept ${kept.length} of ${ex.length} entries (at/after --since; earlier entries and entries without a timestamp dropped)`);
}

// PROMPTS.md
prompts.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
const P = [
  '# PROMPTS',
  '',
  `Generated by \`scripts/export-logs.mjs\` on ${new Date().toISOString()} from \`${srcDir.replace(process.env.HOME, '~')}\`.`,
  'Every user-typed prompt in chronological order, verbatim, each inside a ```text fenced block (so markdown pasted into a prompt does not render as document structure). Tool results, system/meta messages and subagent prompts are excluded (subagent prompts are in `ai/sessions/subagents/`).',
  '',
];
prompts.forEach((p, i) => {
  P.push(`## ${i + 1}. ${p.ts}`, '');
  P.push(`- Tool: ${p.tool}`, `- Model: ${p.model}`, `- Session: ${p.sessionId}`);
  if (p.permissionMode) P.push(`- Permission mode: ${p.permissionMode}`);
  P.push(`- Files/attachments passed: ${p.attachments.length ? p.attachments.join(', ') : 'none (inline text only)'}`, '');
  P.push(block(p.text, Infinity, 'text'));
});
if (extraFile) {
  extraPrompts.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  P.push('', '# Advisory session', '', `Separate planning chat used during the timed work. Only prompts at/after ${extraSince} are included. Raw copy of the entries at/after that time only (redacted): \`ai/sessions/advisory/\`.`, '');
  extraPrompts.forEach((p, i) => {
    P.push(`## A${i + 1}. ${p.ts}`, '', `- Tool: advisory chat (separate session)`, `- Model: ${p.model}`, `- Session: ${p.sessionId}`, '');
    P.push(block(p.text, Infinity, 'text'));
  });
}
write(path.join(root, 'PROMPTS.md'), P.join('\n'));

// subagents.md
subRuns.sort((a, b) => String(a.start).localeCompare(String(b.start)));
const overl = (a, b) => a.start < b.end && b.start < a.end;
const S = ['# Subagent runs', '', 'Derived from subagent transcripts (`<session>/subagents/agent-*.jsonl` + `.meta.json`): start = first entry, end = last entry. "Parallel with" = runs whose time ranges overlap.', ''];
S.push('| # | Agent type | Task | Model | Start | End | Min | Parallel with |', '|---|---|---|---|---|---|---:|---|');
subRuns.forEach((r, i) => {
  const mins = r.start && r.end ? ((new Date(r.end) - new Date(r.start)) / 60000).toFixed(1) : '?';
  const par = subRuns.map((x, j) => (j !== i && overl(r, x) ? `#${j + 1} ${x.type}` : null)).filter(Boolean).join(', ') || '—';
  r.idx = i + 1;
  S.push(`| ${i + 1} | ${r.type} | ${r.description.replace(/\|/g, '/')} | ${r.model} | ${r.start} | ${r.end} | ${mins} | ${par} |`);
});
if (!subRuns.length) S.push('| — | none | | | | | | |');
S.push('', 'Effort per agent is set in `.claude/agents/*.md` frontmatter; transcripts do not record the effective effort per run.');
write(path.join(root, 'ai', 'subagents.md'), S.join('\n') + '\n');

// token-usage.md
const fmt = (n) => n.toLocaleString('en-US');
function costOf(model, u) {
  return u.priced ? u.cost : null;
}
function table(acc) {
  const r = ['| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |', '|---|---:|---:|---:|---:|---:|---:|'];
  let total = 0, priced = true;
  for (const [m, u] of Object.entries(acc)) {
    const c = costOf(m, u);
    if (c == null) priced = false; else total += c;
    const notes = [u.highTier ? `${u.highTier} req >100K prompt tier` : '', u.assumed5m ? `${fmt(u.assumed5m)} write tok assumed 5m` : ''].filter(Boolean).join('; ');
    r.push(`| ${m} | ${u.messages} | ${fmt(u.input)} | ${fmt(u.output)} | ${fmt(u.cacheRead)} | ${fmt(u.cacheCreation)} (${fmt(u.cacheCreation5m)} / ${fmt(u.cacheCreation1h)}) | ${c == null ? 'TODO (no price)' : '~$' + c.toFixed(2)}${notes ? ' (' + notes + ')' : ''} |`);
  }
  r.push(`| **Total** | | | | | | ${priced ? '**~$' + total.toFixed(2) + '**' : 'incomplete — prices TODO'} |`);
  return r.join('\n');
}
const T = [
  '# Token usage',
  '',
  `Generated ${new Date().toISOString()} by \`scripts/export-logs.mjs\`.`,
  '',
  '- **Token counts**: exact, summed from the `usage` field of each assistant message in the transcripts (one count per API message id; subagents included).',
  '- **Cost**: ⚠️ **ESTIMATE** — API-equivalent list price, not actual billing (work may run on a subscription).',
  `- **Pricing source**: ${PRICING_SOURCE}; USD per million tokens, Claude API first-party, standard/global, no fast mode, no batch. Prices were provided by the author.`,
  '- **Method**: cost is computed per API message. Haiku 5.5 is tiered per request: a request whose prompt (input + cache read + cache writes) exceeds 100K tokens uses the higher row. Cache writes use the 5m/1h split recorded in the transcript; where no split is recorded the 5m price is used (**assumption**, counted in the table).',
  '- **Access**: subscription (Claude plan via Claude Code, confirmed by the author) — there is no per-token bill; these are API-equivalent estimates.',
  '',
  '## All sessions',
  '',
  table(usageAll),
  '',
  '## Per session / subagent',
  '',
];
for (const [k, acc] of Object.entries(usageBySession)) T.push(`### ${k}`, '', table(acc), '');
T.push('## Sessions', '', '| Session | Title | First | Last | Lines |', '|---|---|---|---|---:|');
for (const s of sessionMeta) T.push(`| ${s.id} | ${s.title || ''} | ${s.first} | ${s.last} | ${s.lines} |`);
write(path.join(root, 'ai', 'token-usage.md'), T.join('\n') + '\n');

console.log(`Source: ${redact(srcDir)}`);
console.log(`Main sessions: ${main.length}, subagent transcripts: ${sub.length}`);
console.log(`User prompts extracted: ${prompts.length}`);
for (const [m, u] of Object.entries(usageAll)) console.log(`  ${m}: msgs=${u.messages} in=${u.input} out=${u.output} cacheRead=${u.cacheRead} cacheCreate=${u.cacheCreation}`);
if (extraFile) console.log(`Advisory prompts since ${extraSince}: ${extraPrompts.length}`);
console.log(`Subagent runs: ${subRuns.length}`);
console.log(`Redactions: ${JSON.stringify(redactStats)}`);
console.log('Wrote PROMPTS.md, ai/token-usage.md, ai/subagents.md, ai/sessions/');
