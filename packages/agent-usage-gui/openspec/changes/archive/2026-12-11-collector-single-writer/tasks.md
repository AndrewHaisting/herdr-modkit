# Tasks

## 1. State lock in the collector

- [x] 1.1 Add `acquireLock(stateDir, purpose, waitMs)` / `releaseLock` to `collect.mjs` (`O_EXCL` create, `{pid, at, token, purpose}`, 100 ms synchronous polling, dead-pid or >30 s stale takeover via rename-then-verify, token-checked release; wait overridable by `AGENT_USAGE_LOCK_WAIT_MS`). Verify with a test that a lock left by a dead pid is taken over and removed after the run.
- [x] 1.2 Route the Antigravity refresh in `readAgyLimits` through the lock: a TTL hit skips the lock; the holder calls `agy` and writes the cache; a run that waited re-reads the cache and uses a reading written after its real start time, otherwise falls back with `staleError` / `error`, never calling `agy`. Verify with tests: two simultaneous `--limits --force` runs invoke the fake `agy` once and print the same reading, and a run blocked by a live holder with a short wait override returns the cached reading with `staleError` and no `agy` call.
- [x] 1.3 Make sure `--no-state` takes no lock and writes nothing. Verify with a test that a full `--no-state` run leaves the state dir absent.

## 2. Collector-owned snapshot

- [x] 2.1 In full mode with state enabled, write the printed document to `<state>/snapshot.json` under the lock, skipping it when the existing snapshot's `at` is newer or the lock can't be taken; `--limits` never writes it. Verify with tests: the snapshot matches stdout after a full run, is unchanged after a `--limits` run, and is unchanged when it holds a newer `at`.
- [x] 2.2 Remove `saveSnapshot`, `snapText` and the `writeTextFile` import from `main.js` so the dashboard only restores and applies collector output. Verify with `herdr-app check` on the mod and by grepping that `main.js` no longer references `writeTextFile`.
- [x] 2.3 Update `README.md` with the collector being the single writer of `~/.local/state/agent-usage-gui/` (`snapshot.json`, `agy-quota.json`, `collect.lock`), and the `--state` help text in `collect.mjs`. Verify by reading the rendered section.

## 3. Integration

- [x] 3.1 Run `node --test test/*.test.mjs` and `herdr-app check` for the mod; verify both pass.

## Workflow follow-up

- Archive the change as the PR's last commit once the human agrees the work is done.
- Open the PR with `gh-ahaisting-agent-session pr create --reviewer AndrewHaisting`.
