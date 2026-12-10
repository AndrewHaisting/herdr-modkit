# Design

## Context

See `proposal.md` for motivation. Today `./cellar` (a 281-line POSIX shell script at the repo root) is the sole distribution mechanism for packages under `packages/<name>/`. Two packages already exercise parts of `./cellar` in their own test suites:
- `packages/fork-session/test/install.test.sh` tests mod symlinking and `keys.json` merge/save/restore/symlink preservation.
- `packages/tab-namer/test/tab-namer.test.sh` tests `claude-hooks.json` and `agy-hooks.json` install/remove, idempotency, missing-file creation, and corrupt-JSON refusal.

However, several root-level `./cellar` behaviors (`list` output and blurb stripping, `--copy`, overwrite protection on non-symlink destinations, foreign-symlink skip on remove, missing `keys.json` warning, multiple-package invocations, and CLI error handling) have no direct automated tests, and the root `openspec/specs/` directory is empty.

## Goals / Non-Goals

**Goals:**
- Document the exact observable behavior of `./cellar` and the root package layout contract across four cohesive capability specs.
- Verify every specified requirement against the current `./cellar` implementation using isolated, temporary-directory tests.
- Keep `packages/cellar-openspec-gui/openspec/` untouched and keep individual package internals (`tab-namer`, `fork-session`, `cellar-openspec-gui`) out of root `openspec/specs/`.

**Non-Goals:**
- Changing `./cellar`, `README.md`, or `AGENTS.md`.
- Adding OpenSpec directories or specs for `tab-namer` or `fork-session`.
- Migrating `packages/cellar-openspec-gui/openspec/` to the repo root.

## Decisions

### 1. Four focused capabilities instead of a single `cellar` spec
We split the baseline into `package-layout`, `cellar-mods`, `cellar-keys`, and `cellar-hooks`.
- **Rationale:** Each area has independent failure modes, config targets (`HERDR_APP_HOME/mods`, `HERDR_APP_HOME/keys.json`, `CLAUDE_CONFIG_DIR/settings.json`, `AGY_CONFIG_DIR/hooks.json`), and evolution cadence. Future changes (e.g., adding a new agent hook target or changing `list` formatting) can delta a single focused spec.
- **Alternative considered:** One monolithic `cellar` spec. Rejected because it would quickly become a catch-all and make future deltas noisy.

### 2. Root `openspec/` covers distribution and root docs only
Individual packages either remain unspecced (`tab-namer`, `fork-session`) or keep their own package-local `openspec/` (`cellar-openspec-gui`).
- **Rationale:** Matches the repo's monorepo-of-mods structure where `./cellar` and `README.md` are the only shared root surface.

### 3. Add a root `test/cellar.test.sh` for untested CLI behaviors
During apply, add a lightweight POSIX shell test script at `test/cellar.test.sh` covering the `package-layout`, `cellar-mods`, and remaining `cellar-keys`/`cellar-hooks` scenarios not already covered by `packages/fork-session/test/install.test.sh` and `packages/tab-namer/test/tab-namer.test.sh`.
- **Rationale:** Keeps test verification fast, zero-dependency (POSIX `sh` + `jq`, same as `./cellar`), and strictly isolated via `HERDR_APP_HOME`, `CLAUDE_CONFIG_DIR`, `AGY_CONFIG_DIR`, and a stub `herdr-app` binary on `PATH`.
- **Alternative considered:** Adding those tests inside `packages/fork-session/test/` or `packages/tab-namer/test/`. Rejected because `list`, `--copy`, and CLI dispatch belong to `./cellar` itself, not to any single package.

## Risks / Trade-offs

- **[Hybrid package status in `list`]**: If a package ever ships both `mods/` and hooks, `./cellar list` currently checks only `mods/` status and ignores hook status. → Recorded as current behavior; address in a follow-up change if hybrid packages are introduced.
- **[Partial hook status in `list`]**: For a hook-only package with both `claude-hooks.json` and `agy-hooks.json`, `./cellar list` reports `hooked` if either config has the package's hooks. → Recorded as current behavior; revisit if per-agent status becomes important.
- **[Corrupt `keys.json` handling]**: Unlike `settings.json` and `hooks.json`, `./cellar` does not explicitly pre-validate `$HERDR_APP_HOME/keys.json` before invoking `jq` (though `set -e` aborts before writing if `jq` fails). → Recorded as a follow-up observation, not changed in this baseline.
