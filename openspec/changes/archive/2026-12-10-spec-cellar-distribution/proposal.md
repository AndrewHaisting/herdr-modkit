# Proposal

## Why

The repo root now has an `openspec/` directory for repo-wide distribution and documentation behavior, but `openspec/specs/` is empty. Recent changes—such as adding Antigravity hook support (`agy-hooks.json`) to `./cellar`—have evolved the cellar CLI and package contract without written specifications to check against. Recording how `./cellar` and the package layout already work establishes a baseline before future distribution changes build on them.

## What Changes

- Add baseline specs for the repo's distribution CLI (`./cellar`) and package layout/documentation conventions, describing existing behavior as it works today. No new behavior.
- Leave `./cellar`, `README.md`, `AGENTS.md`, and individual package internals (`tab-namer`, `fork-session`, `cellar-openspec-gui`) unchanged.
- Add a focused test verification pass covering existing `./cellar` behaviors that are specified but not yet directly exercised by automated tests (e.g., `list`, `--copy`, mod install/remove guards, and CLI error handling), using temporary directories so the machine's live Herdr, Claude, and Antigravity configs are never touched.
- Record any minor edge-case gaps discovered while checking the specs against `./cellar` as follow-up notes in `design.md`, rather than changing `./cellar` in this baseline change.

## Capabilities

### New Capabilities

- `package-layout`: Package structure under `packages/<name>/`, package recognition rules, README blurb extraction, `./cellar list` status reporting, CLI subcommand dispatch, and root `README.md` catalog conventions.
- `cellar-mods`: Installing (`--copy` or symlink) and removing Herdr mod directories from a package's `mods/<id>/` into `$HERDR_APP_HOME/mods/`, including overwrite protection, symlink-origin checks, and optional `herdr-app check` validation.
- `cellar-keys`: Merging a package's `keys.json` into `$HERDR_APP_HOME/keys.json` on install, saving replaced bindings under `$HERDR_APP_HOME/.cellar/<name>.keys.json`, preserving symlinks, and restoring or unbinding on remove without clobbering user-rebound keys.
- `cellar-hooks`: Installing and removing Claude Code hooks (`claude-hooks.json` -> `$CLAUDE_CONFIG_DIR/settings.json`) and Antigravity hooks (`agy-hooks.json` -> `$AGY_CONFIG_DIR/hooks.json`) with `{pkg}` expansion, idempotent strip-and-merge, corrupt-JSON refusal, and symlink preservation.

### Modified Capabilities

None. The root `openspec/specs/` directory has no specs yet.

## Impact

- Adds `openspec/specs/package-layout/`, `openspec/specs/cellar-mods/`, `openspec/specs/cellar-keys/`, and `openspec/specs/cellar-hooks/` when archived.
- Adds root-level `cellar` tests (location and scope defined in `design.md` and `tasks.md`) during apply without changing `./cellar`, `README.md`, or `AGENTS.md`.
- Specified code and docs: `./cellar` and the package layout/distribution contract in `README.md`.
