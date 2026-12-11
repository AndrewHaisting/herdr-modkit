# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
