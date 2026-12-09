# Token usage

Generated 2026-12-09T20:42:03.291Z by `scripts/export-logs.mjs`.

- **Token counts**: exact, summed from the `usage` field of each assistant message in the transcripts (one count per API message id; subagents included).
- **Cost**: ⚠️ **ESTIMATE** — API-equivalent list price, not actual billing (work may run on a subscription).
- **Pricing source**: https://platform.claude.com/docs/en/about-claude/pricing (accessed 2026-12-09); USD per million tokens, Claude API first-party, standard/global, no fast mode, no batch. Prices were provided by the author.
- **Method**: cost is computed per API message. Haiku 5.5 is tiered per request: a request whose prompt (input + cache read + cache writes) exceeds 100K tokens uses the higher row. Cache writes use the 5m/1h split recorded in the transcript; where no split is recorded the 5m price is used (**assumption**, counted in the table).
- **Access**: subscription (Claude plan via Claude Code, confirmed by the author) — there is no per-token bill; these are API-equivalent estimates.

## All sessions

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-opus-5-5 | 345 | 740 | 330,438 | 65,580,278 | 624,907 (44,343 / 580,564) | ~$24.59 |
| claude-haiku-5-5 | 10 | 22 | 8,434 | 120,378 | 36,824 (36,824 / 0) | ~$0.01 |
| claude-sonnet-5-5 | 19 | 40 | 44,545 | 603,061 | 98,281 (98,281 / 0) | ~$0.75 |
| **Total** | | | | | | **~$25.36** |

## Per session / subagent

### 647205fb-0a21-42a7-8c88-45c59b19f0f6

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-opus-5-5 | 297 | 640 | 251,914 | 60,360,455 | 457,628 (0 / 457,628) | ~$20.77 |
| **Total** | | | | | | **~$20.77** |

### 8117d483-1586-4c25-9cbf-0f4b8314248c

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-opus-5-5 | 41 | 86 | 68,443 | 5,061,961 | 122,936 (0 / 122,936) | ~$3.37 |
| **Total** | | | | | | **~$3.37** |

### 647205fb-0a21-42a7-8c88-45c59b19f0f6 › agent-a11e8146866af08dd

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-opus-5-5 | 7 | 14 | 10,081 | 157,862 | 44,343 (44,343 / 0) | ~$0.45 |
| **Total** | | | | | | **~$0.45** |

### 647205fb-0a21-42a7-8c88-45c59b19f0f6 › agent-a7dde4b82a598545c

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-haiku-5-5 | 7 | 16 | 6,880 | 99,752 | 23,618 (23,618 / 0) | ~$0.01 |
| **Total** | | | | | | **~$0.01** |

### 647205fb-0a21-42a7-8c88-45c59b19f0f6 › agent-aa7cadb89d22ba0f6

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-sonnet-5-5 | 14 | 30 | 30,145 | 503,731 | 56,154 (56,154 / 0) | ~$0.49 |
| **Total** | | | | | | **~$0.49** |

### 647205fb-0a21-42a7-8c88-45c59b19f0f6 › agent-ab72522bf70481e1b

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-sonnet-5-5 | 5 | 10 | 14,400 | 99,330 | 42,127 (42,127 / 0) | ~$0.26 |
| **Total** | | | | | | **~$0.26** |

### 647205fb-0a21-42a7-8c88-45c59b19f0f6 › agent-ab8341227bbe3c4a9

| Model | Msgs | Input | Output | Cache read | Cache creation (5m / 1h) | Est. cost (USD) |
|---|---:|---:|---:|---:|---:|---:|
| claude-haiku-5-5 | 3 | 6 | 1,554 | 20,626 | 13,206 (13,206 / 0) | ~$0.00 |
| **Total** | | | | | | **~$0.00** |

## Sessions

| Session | Title | First | Last | Lines |
|---|---|---|---|---:|
| 647205fb-0a21-42a7-8c88-45c59b19f0f6 | Flowboard session 2 timed assignment | 2026-12-09T19:19:59.583Z | 2026-12-09T20:42:02.198Z | 3368 |
| 8117d483-1586-4c25-9cbf-0f4b8314248c | Lanes project logging skeleton | 2026-12-09T18:58:24.501Z | 2026-12-09T19:18:34.422Z | 556 |
