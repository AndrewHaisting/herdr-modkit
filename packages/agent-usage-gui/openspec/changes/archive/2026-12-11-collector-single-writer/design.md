# Design

## Context

`collect.mjs` is a synchronous, dependency-free Node script. It is started by `exec` from two places: every sidebar widget (`glance.js`, `--limits`, 20 s exec timeout, every 60 s plus manual refresh) and the dashboard (`main.js`, full scan, 60 s timeout, every 3 min). `agy usage --json` is the only slow, side-effecting input (12 s timeout), and its result is cached in `agy-quota.json`. The dashboard currently writes `snapshot.json` itself with `writeTextFile` compare-and-swap. See proposal.md for why this changes, and the delta specs for the required behaviour.

## Goals / Non-Goals

**Goals:**
- Hold the lock only around state work (the `agy` refresh and the snapshot write), never around transcript scanning, so a slow full scan can't stall sidebar polls.
- Keep every sidebar run well under its 20 s exec timeout, even when it has to wait.

**Non-Goals:**
- Coordinating the UI processes themselves. Polling, shared state (`agent-usage-gui.limits`) and the sidebar's lost-poll handling stay as they are.
- Locking reads. `agy-quota.json` and `snapshot.json` are replaced by atomic rename, so readers never see a partial file.

## Decisions

### Lock file created with `O_EXCL`, holding the pid and a timestamp
`fs.openSync(lock, "wx")` creates `<state>/collect.lock` atomically and fails if it already exists. The file holds `{ pid, at, token, purpose }`. `purpose` is `agy` or `snapshot`: a run that only waited behind a snapshot write still refreshes `agy` itself. The run waits by polling every 100 ms, using `Atomics.wait` on a `SharedArrayBuffer` as a synchronous sleep, so the script stays synchronous.
*Alternatives:* `mkdir` locks (same atomicity, but nowhere convenient to store owner info); `flock` (not available from Node without native addons).

### Stale detection: dead pid or more than 30 s old
`process.kill(pid, 0)` throwing `ESRCH` means the owner is gone, so the lock is taken over at once. A lock older than 30 s (longer than any `agy` call plus the snapshot write) is also stale, which covers pid reuse and hung processes. Takeover renames the lock to a unique name first. Only one taker's rename succeeds. That taker re-reads the renamed file to confirm it is still the stale lock it judged, then deletes it and retries the create. Release only deletes the lock when its token is still ours, so a run whose lock was taken over can't delete the new owner's lock.

### A run that waited never calls `agy`
If the lock is held by a live process, the run waits up to 14 s (longer than the 12 s `agy` timeout). It then re-reads the cache and uses the reading if `agy-quota.json` was modified after the run's real start, even with `--force`, because that reading is at least as fresh as anything it could fetch. If no such reading exists (the holder failed, or the wait ran out), it falls back exactly as for an `agy` failure. Never calling `agy` after waiting caps a sidebar run at about 14 s of waiting plus parsing, and it means a failing `agy` isn't hit once per waiting run.
*Alternative:* retry `agy` after acquiring the lock. Rejected: 14 s + 12 s can exceed the sidebar's 20 s timeout.

Freshness is judged by the file's mtime against the wall-clock start time, not by the reading's `at`, because `at` follows `--now`, which tests pin. The TTL check keeps using `now` as before.

### A cache hit within the TTL skips the lock entirely
Most runs fall inside the 2-minute TTL and only read the cache. They never touch the lock, so there is no contention in the common case.

### Snapshot written at the end of a full run, newest `at` wins
After building the document, a full run takes the lock (same 14 s wait). If the current snapshot's `at` is later than the document's `at`, it skips the write; otherwise it calls `writeAtomic(snapshot, doc)`. This stops a slow, older scan from overwriting a newer one. If it can't get the lock, it skips the write. The document is still printed, and the next run will persist one.

### Test-only wait override
The environment variable `AGENT_USAGE_LOCK_WAIT_MS` overrides the 14 s wait, so tests can cover the "holder never finishes" path in under a second. It is not a CLI flag and is not documented for users.

### Dashboard becomes a reader
`main.js` drops `saveSnapshot`, `snapText` and the `writeTextFile` import. It still restores from the snapshot on open and applies the collector's stdout. `glance.js` is unchanged.

## Risks / Trade-offs

- [The snapshot is now written synchronously by the collector, adding I/O to each full run] → It is one atomic write of a document the run already serialised. The cost is negligible next to the transcript scan.
- [Stale takeover can race between two takers] → Rename-then-verify means only one taker wins. The loser goes back to waiting.
- [A pid reused by an unrelated process keeps a lock looking "live"] → The 30 s age limit still expires it.
- [The `--force` button sometimes returns a reading another run just fetched rather than calling `agy` again] → That reading is newer than the click, which is what the user wants.

## Migration Plan

No data migration. The `snapshot.json` format is unchanged, and the first full run after upgrade overwrites it. If a run is killed mid-way, any leftover `collect.lock` is cleared by stale detection. Rollback is reverting the commit. The old dashboard writer and the new collector writer produce the same format.
