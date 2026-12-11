# Proposal

## Why

Each sidebar widget (one per Herdr window) and the dashboard start `collect.mjs` on their own. When the 2-minute Antigravity cache expires, several runs can call `agy usage --json` at once and race to write `agy-quota.json`. `snapshot.json` is written by a different process (the dashboard, through `writeTextFile` with a compare-and-swap retry) than the one that produced the data. The state directory has no single owner, so `agy` gets called more than needed and the files reflect whichever writer finished last.

## What Changes

- `collect.mjs` takes an exclusive lock in the state dir (`<state>/collect.lock`) before it refreshes Antigravity quotas or writes any state file. Only one collector run refreshes and writes at a time.
- A run that finds the lock held waits a bounded time for it. Once it has the lock, it re-reads the cache, so it reuses a reading the previous holder just wrote instead of calling `agy` again. A lock left behind by a dead or hung run is treated as stale after a timeout and taken over.
- A run that can't get the lock in time still prints a document built from the cached state. It never blocks the UI past its exec timeout.
- `collect.mjs` becomes the only writer of `<state>/snapshot.json`: a full-mode run writes the document it prints, atomically, while holding the lock. `--limits` runs don't overwrite the snapshot with a document that has no rows.
- **BREAKING (internal):** the dashboard (`main.js`) stops writing `snapshot.json` and only reads it. It still restores from the snapshot on open and still applies the collector's stdout.
- `--no-state` keeps its meaning: no lock, no cache reads, and no state writes (including the snapshot).

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `usage-collection`: adds requirements for state-dir locking (one writer at a time, bounded wait, stale-lock takeover, re-checking the cache after getting the lock) and for the collector writing `snapshot.json` in full mode. The Antigravity caching requirement changes so concurrent runs share a single `agy` refresh.
- `usage-ui`: the dashboard lifecycle requirement no longer says the dialog persists the snapshot. It restores from the snapshot the collector wrote and applies the collector's output.

## Impact

- `mods/agent-usage-gui/collect.mjs`: lock acquire and release around state reads and writes, a snapshot write in full mode, and cache re-reads after the lock is acquired.
- `mods/agent-usage-gui/main.js`: remove `saveSnapshot`, the `writeTextFile` usage, and its compare-and-swap retry.
- `mods/agent-usage-gui/glance.js`: no behaviour change. It still reads `snapshot.json` as a fallback when shared state is empty.
- `test/usage.test.mjs`: new tests for concurrent runs (one `agy` invocation), stale-lock takeover, the snapshot written by the collector, and `--no-state` leaving no files.
- Files under `~/.local/state/agent-usage-gui/`: a new `collect.lock`. `snapshot.json` keeps the same format but now has a different writer.
- No new dependencies (pure Node `fs`).
