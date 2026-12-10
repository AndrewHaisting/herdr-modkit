# Tasks

## 1. package-layout and CLI verification (`test/cellar.test.sh`)

- [x] 1.1 Create `test/cellar.test.sh` with an isolated scratch environment (`HERDR_APP_HOME`, `CLAUDE_CONFIG_DIR`, `AGY_CONFIG_DIR`, and a stub `herdr-app` on `PATH`) and verify `./cellar`, `./cellar list`, and `./cellar ls` print the `PACKAGE STATUS WHAT` header, list recognized packages with stripped Markdown blurbs, and show `-` when uninstalled. Run `sh test/cellar.test.sh` and verify it passes.
- [x] 1.2 Add CLI dispatch and error-handling checks to `test/cellar.test.sh`: `--help`/`-h`/`help` exit 0 with usage text; unknown commands, unknown install flags, missing package arguments, and unknown package names exit non-zero with `cellar:` diagnostics on stderr. Verify `sh test/cellar.test.sh` passes.
- [x] 1.3 Add a check to `test/cellar.test.sh` verifying every recognized package under `packages/` has a matching `[<name>](packages/<name>)` entry in the root `README.md` catalog table. Verify `sh test/cellar.test.sh` passes.

## 2. cellar-mods verification

- [x] 2.1 Add symlink and `--copy` install checks to `test/cellar.test.sh`: default install creates a symlink (`linked` in `list`), reinstall replaces an existing symlink, `--copy` (before or after package name) creates a real directory (`installed` in `list`), and `herdr-app check` is invoked without failing install on non-zero exit. Verify `sh test/cellar.test.sh` passes.
- [x] 2.2 Add overwrite protection, safe removal, and multi-package checks to `test/cellar.test.sh`: installing over an existing non-symlink directory fails without modifying it; removing deletes a checkout symlink or copied directory; removing leaves a symlink pointing outside the checkout untouched with a `skipped` notice on stderr; installing and removing multiple packages in one command succeeds. Verify `sh test/cellar.test.sh` passes.

## 3. cellar-keys and cellar-hooks verification

- [x] 3.1 Add missing-`keys.json` warning and symlinked-hook-config preservation checks to `test/cellar.test.sh` (covering the scenarios not already tested by `packages/fork-session/test/install.test.sh` and `packages/tab-namer/test/tab-namer.test.sh`). Verify `sh test/cellar.test.sh` passes.
- [x] 3.2 Run the existing package-level cellar tests (`sh packages/fork-session/test/install.test.sh` and `bash packages/tab-namer/test/tab-namer.test.sh`) alongside `sh test/cellar.test.sh` and verify all suites pass.

## Workflow follow-up

- Once the user agrees the specs and tests are complete, archive `spec-cellar-distribution` in the same PR so `openspec/specs/` receives `package-layout`, `cellar-mods`, `cellar-keys`, and `cellar-hooks`.
