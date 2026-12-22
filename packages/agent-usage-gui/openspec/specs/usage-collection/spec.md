# usage-collection Specification

## Purpose

Collects current quota readings and local transcript usage across Claude Code, Codex, and Antigravity (`agy`) into a single versioned JSON document without external dependencies.

## Requirements

### Requirement: Collector CLI and output modes
The collector (`collect.mjs`) SHALL run on Node >= 18, including through symlinked mod directories, and write one version-1 JSON document (`v: 1`) to stdout. In `--limits` mode it SHALL skip transcript scanning and return only quota limits, timestamp, timezone, and timing metadata (`took.limitsOnly: true`). It SHALL support `--home`, `--state`, `--no-state`, `--force`, `--no-agy`, `--agy-cmd`, `--now`, `--pretty`, and `--help`.

#### Scenario: Fast limits-only poll through a symlinked mod directory
- **WHEN** `collect.mjs` is invoked through a symlink with `--home <tmp> --no-state --limits --no-agy`
- **THEN** it exits with status `0` and outputs valid JSON with `v: 1`, `took.limitsOnly: true`, and no `rows` or `sessions`

#### Scenario: Unknown flag
- **WHEN** `collect.mjs` is invoked with an unrecognized flag
- **THEN** it writes an error message to stderr and exits with status `1`

### Requirement: Claude Code quota reading
The collector SHALL read Claude Code quotas from `<home>/.claude/statusline/.usage-cache.json`, supporting both flat (`sevenDay`, `fiveHour`) and nested (`week.pct`, `fiveHour.pct`) fields, and record the file's modification time as `limits.claude.at`. When the file is missing, unreadable, or lacks both percentages, `limits.claude` SHALL be `null`.

#### Scenario: Statusline cache with weekly and 5-hour quotas
- **WHEN** `.claude/statusline/.usage-cache.json` contains `fiveHour: 45` and `sevenDay: 22` with reset timestamps
- **THEN** `limits.claude.fiveHour.pct` is `45`, `limits.claude.week.pct` is `22`, and `limits.claude.at` is the file's mtime in ms

### Requirement: Codex quota reading
The collector SHALL extract the latest Codex `rate_limits` event (ignoring payloads with a non-empty `limit_name` or a `limit_id` other than `codex`), mapping `window_minutes >= 10000` to `week`, shorter windows to `short`, and preserving `plan_type`. In `--limits` mode it SHALL tail-read up to 512 KiB from up to the 5 most recently modified `.jsonl` files under `<home>/.codex/sessions`.

#### Scenario: Codex session contains primary short and secondary weekly limits
- **WHEN** a Codex session emits a `token_count` event with `rate_limits.primary` (`window_minutes: 300`, `used_percent: 18`), `rate_limits.secondary` (`window_minutes: 10080`, `used_percent: 31`), and `plan_type: "plus"`
- **THEN** `limits.codex` has `short.pct: 18`, `week.pct: 31`, and `plan: "plus"`

#### Scenario: Model-specific Codex limit is ignored
- **WHEN** a `rate_limits` payload has `limit_id: "spark"` or a non-empty `limit_name`
- **THEN** that payload is ignored when selecting `limits.codex`

### Requirement: Antigravity quota parsing
Unless `--no-agy` is passed, the collector SHALL invoke `agy usage --json` (or `--agy-cmd`), convert each bucket's `remaining_fraction` to used percentage `round((1 - remaining_fraction) * 1000) / 10`, and separate groups into `gemini` (group name or bucket id matching `gemini`) and `thirdParty`, each with `week` and `fiveHour` buckets.

#### Scenario: Parsing Gemini and third-party quota groups
- **WHEN** `agy usage --json` returns a `"Gemini Models"` group with `remaining_fraction: 0.974` (weekly) and `0.926` (5h) plus a `"Claude and GPT models"` group at `remaining_fraction: 1`
- **THEN** `limits.antigravity.gemini.week.pct` is `2.6`, `limits.antigravity.gemini.fiveHour.pct` is `7.4`, and `limits.antigravity.thirdParty.week.pct` is `0`

### Requirement: Antigravity quota caching and fallback
The collector SHALL cache Antigravity quota readings in `<state>/agy-quota.json` with a 2-minute TTL, bypassing the cache when `--force` is set. If invoking or parsing `agy` fails while a valid cached reading exists, it SHALL return the cached reading with `staleError` set; otherwise it SHALL return an object with `error` set. The cache SHALL only be written by the run holding the state lock.

#### Scenario: Cache hit within TTL vs forced refresh
- **WHEN** `<state>/agy-quota.json` is less than 2 minutes old and `--force` is not set
- **THEN** the collector returns the cached reading without invoking `agy`
- **WHEN** `--force` is set
- **THEN** the collector invokes `agy` and overwrites the cache on success

#### Scenario: CLI failure falls back to stale cache
- **WHEN** `agy usage --json` exits non-zero and a previous valid cached reading exists
- **THEN** `limits.antigravity` preserves the cached `gemini` and `thirdParty` quotas and sets `staleError`

### Requirement: Claude Code transcript scanning and deduplication
In full mode, the collector SHALL scan `<home>/.claude/projects/**/*.jsonl` for `assistant` usage, `cost-state`, and `ai-title` entries, ignoring `<synthetic>` models. Later streamed chunks for the same message ID within a file SHALL overwrite earlier ones, and the earliest-ending file SHALL own any message ID duplicated across resumed files. Subagent files (depth >= 3) and `isSidechain: true` entries SHALL be marked `sub: true`.

#### Scenario: Streamed assistant chunks do not double-count
- **WHEN** a Claude transcript contains two `assistant` entries for `msg_1`, first with `output_tokens: 100` and later with `output_tokens: 400`
- **THEN** the collected row records `out: 400` rather than `500`

### Requirement: Claude Code cost attribution
For sessions with `cost-state`, the collector SHALL subtract prior sessions sharing the same project directory and `startTime`, then allocate each model's cost across events proportionally by weighted tokens (`in + 5*out + 0.1*cr + 1.25*cw5 + 2*cw1h`). When `cost-state` is absent for a model, it SHALL fall back to `estimateCost` with `est: true`.

#### Scenario: Session with cost-state uses direct cost
- **WHEN** a Claude session records `cost-state` with `modelUsage["claude-opus-5-5"].costUSD: 0.42`
- **THEN** the collected row records `cost: 0.42` and `est: false`

### Requirement: Codex transcript scanning and deduplication
In full mode, the collector SHALL scan `<home>/.codex/sessions/**/*.jsonl` and `<home>/.codex/archived_sessions/**/*.jsonl` for `session_meta`, `turn_context`, and `token_count` events. It SHALL skip consecutive events with identical `total_token_usage.total_tokens`, keep only the earliest timestamp across forked replays with identical token fingerprints, split `cached_input_tokens` out of `input_tokens`, mark subagent threads `sub: true`, and estimate cost via `estimateCost`.

#### Scenario: Duplicate consecutive total_tokens and cached input split
- **WHEN** a Codex rollout logs `input_tokens: 2500`, `cached_input_tokens: 1000`, `output_tokens: 500` with `total_tokens: 3000`, followed immediately by another event with `total_tokens: 3000`
- **THEN** the duplicate event is ignored and the collected row records `in: 1500`, `cr: 1000`, `out: 500`

### Requirement: Antigravity transcript scanning and metadata
In full mode, the collector SHALL scan `brain/*/transcript.jsonl` (under `.system_generated/logs/`) in `<home>/.gemini/antigravity-cli` and `<home>/.gemini/antigravity`, deduplicating by conversation ID. It SHALL read non-zero `PLANNER_RESPONSE` entries (summing `output_tokens + thinking_tokens` into `out`), enrich conversations with title, decoded `workspace_uris` path, and subagent nesting from `conversation_summaries.db` via read-only `sqlite3`, and estimate cost via `estimateCost`.

#### Scenario: Antigravity conversation with sqlite metadata
- **WHEN** `transcript.jsonl` has a `PLANNER_RESPONSE` with `model: "gemini-4-neon-high"`, `input_tokens: 12000`, `cache_read_tokens: 8000`, `output_tokens: 600` and `conversation_summaries.db` maps that conversation to title `"Build usage mod"` and workspace `"file:///Users/me/herdr-modkit"`
- **THEN** the collected row has `project: "/Users/me/herdr-modkit"`, `in: 12000`, `cr: 8000`, `out: 600`, and the session has `title: "Build usage mod"` and `tok: 20600`

### Requirement: Project path normalization across worktrees
The collector SHALL normalize session working directories by stripping `/.claude/worktrees/<name>` segments and, for paths under Herdr's configured or default (`<home>/.herdr/worktrees`) worktree directory, mapping `<worktreesDir>/<repoName>/<wtName>[/<tail>]` back to the unique non-worktree repo path sharing `<repoName>` when one exists.

#### Scenario: Claude worktree path collapses to its repository
- **WHEN** a session's cwd is `/Users/me/repos/app/.claude/worktrees/fix-bug`
- **THEN** its normalized project path is `/Users/me/repos/app`

### Requirement: Row bucketing and session summary output
In full mode, the collector SHALL aggregate events into chronologically sorted `rows` keyed by `(local date, hour start or null, agent, project, model, sub)`, keeping local hour `h` for the today and the previous 28 complete local days and `h: null` for older dates. It SHALL also emit `sessionCount` and `sessions` with up to the 50 largest sessions by total tokens, including each session's dominant model and subagent token fraction.

#### Scenario: Recent events retain hourly granularity while older events collapse to daily
- **WHEN** events occur today and 29 days ago for the same agent, project, and model
- **THEN** today's row has a numeric hour `h` and the 29-day-old row has `h: null`

#### Scenario: Local hour repeats at a daylight-saving transition
- **WHEN** two distinct elapsed hours share a local hour label
- **THEN** their hourly rows carry distinct timestamps

### Requirement: One collector writes the state directory at a time
When state is enabled, the collector SHALL hold an exclusive lock in the state directory (`<state>/collect.lock`) while it refreshes Antigravity quotas or writes any state file, and SHALL release it before exiting. A lock whose owning process is no longer running, or that is older than 30 seconds, SHALL be treated as stale and taken over. With `--no-state`, the collector SHALL neither take the lock nor create any file.

#### Scenario: Lock is released after a run
- **WHEN** `collect.mjs --limits` runs with a state directory and a working `agy`
- **THEN** it exits with status `0` and `<state>/collect.lock` no longer exists

#### Scenario: Stale lock from a dead process is taken over
- **WHEN** `<state>/collect.lock` names a process that is no longer running and `collect.mjs --limits --force` runs
- **THEN** the collector takes over the lock, invokes `agy`, writes `agy-quota.json`, and removes the lock before exiting

#### Scenario: No state means no files
- **WHEN** `collect.mjs --no-state` runs in full mode
- **THEN** no lock, quota cache, or snapshot file is created

### Requirement: Concurrent runs share one Antigravity refresh
A collector run that finds the lock held by a live process SHALL wait up to 14 seconds for it and SHALL NOT invoke `agy` itself. Once the lock is free it SHALL re-read `agy-quota.json` and return that reading, even under `--force`, when the reading was written after the run started. Otherwise, or when the wait runs out, it SHALL fall back as for an `agy` failure: return the cached reading with `staleError` set, or an object with `error` set.

#### Scenario: Two simultaneous forced polls call agy once
- **WHEN** two `collect.mjs --limits --force` runs start at the same time against the same state directory
- **THEN** `agy` is invoked exactly once and both runs output the same `limits.antigravity` reading

#### Scenario: Lock holder never finishes
- **WHEN** a live process holds `<state>/collect.lock` for longer than the wait and the cached reading is older than the 2-minute TTL
- **THEN** the waiting run exits with status `0`, does not invoke `agy`, and returns the cached reading with `staleError` set

### Requirement: Collector writes the dashboard snapshot
In full mode with state enabled, the collector SHALL write the document it prints to `<state>/snapshot.json`, atomically and while holding the lock, unless the existing snapshot has a newer `at`. `--limits` runs SHALL NOT write the snapshot. If the lock cannot be taken in time, the collector SHALL skip the write and still print the document.

#### Scenario: Full run persists the snapshot
- **WHEN** `collect.mjs` runs in full mode with a state directory
- **THEN** `<state>/snapshot.json` contains a `v: 1` document identical to the one written to stdout

#### Scenario: Limits-only run leaves the snapshot alone
- **WHEN** a snapshot exists and `collect.mjs --limits` runs
- **THEN** `<state>/snapshot.json` is unchanged

#### Scenario: Older run does not overwrite a newer snapshot
- **WHEN** `<state>/snapshot.json` has `at` later than the run's `--now`
- **THEN** the collector leaves the snapshot unchanged and still prints its document

### Requirement: Observed exhaustion persistence
Full snapshots SHALL retain the earliest observed full reading for each active quota window across refreshes and restarts. A different reset identifies a new window. The timestamp represents an observation.

#### Scenario: A full reading repeats
- **WHEN** a subsequent collection reports the same full quota window
- **THEN** the snapshot retains the first full observation

### Requirement: Background quota history
Fast polls and full scans SHALL retain changed quota readings from the last 28 days in `quota-history.json` under the state lock. Each record SHALL contain only pool, window, plan, duration, percentage, sample time and reset time. A busy lock MAY skip the history update.

#### Scenario: The prototype is closed
- **WHEN** an existing sidebar poll receives a changed valid reading
- **THEN** the collector records the change without scanning transcripts or replacing the full snapshot

#### Scenario: Readings repeat
- **WHEN** simultaneous sessions repeat or lag a percentage for the same plan and window with reset times within one minute
- **THEN** the first observation is retained without duplicate samples

#### Scenario: State is disabled
- **WHEN** the collector runs with `--no-state`
- **THEN** it neither reads nor writes quota history

### Requirement: Finding Node.js
The Agent Usage mod SHALL run its script with `node` from Herdr's PATH. If Node cannot start, it SHALL ask the user's interactive login shell for the Node executable and reuse that path until it stops working. If neither finds Node, it SHALL show an error saying Node.js was not found and how to fix it. Other failures, such as a timeout, SHALL keep their own error.

#### Scenario: Node is added to the PATH only in .zshrc
- **WHEN** Herdr's PATH has no `node` but the user's interactive login shell does
- **THEN** the script runs with the Node executable that shell reports

#### Scenario: Node is not installed
- **WHEN** neither Herdr nor the interactive login shell can find `node`
- **THEN** the mod shows "Node.js not found" with a hint
