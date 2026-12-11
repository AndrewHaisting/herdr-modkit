# Proposal

## Why

The `tab-namer` hook updates on every even prompt (2, 4, 6, ...), skips recovery when a prompt-1 or follow-up rename fails on an odd prompt, writes session/tab state non-atomically (allowing concurrent `UserPromptSubmit`/`PreInvocation` and `Stop` invocations to corrupt `<session>.json` or double-rename), and treats forked tabs (`"... (fork)"`) as manually named so they never auto-update. Tuning the cadence to every 3 prompts with delta-based retry, hardening state writes with atomic swaps and per-session locking, and recognizing forked tab names will keep titles fresh across sessions and forks without unnecessary model calls.

## What Changes

- Change follow-up rename cadence in `packages/tab-namer/hooks/tab-namer.sh` from modulo-2 (`1, 2, 4, 6, ...`) to delta-3 (`last_count == 0 || (count - last_count) >= 3`), naming immediately on prompt 1 (`UserPromptSubmit` / `PreInvocation`, with `Stop` fallback) and refreshing on `Stop` every 3 prompts (`4, 7, 10, ...`), automatically retrying on the next prompt if an update fails.
- Make state file writes (`<session>.json` and `tab-<id>.json`) atomic using temp-file-and-`mv` in `$STATE`.
- Add a lightweight per-session lock (`mkdir`) so concurrent early-hook (`UserPromptSubmit`/`PreInvocation`) and `Stop` runs do not race, double-call the model, or corrupt state on fast turns.
- Treat forked tab names ending in ` (fork)` (created by `fork-session`) as auto-overwritable while continuing to leave manually named tabs untouched.
- Update `packages/tab-namer/README.md` and `packages/tab-namer/test/tab-namer.test.sh` to document and verify the new cadence, retry behavior, atomic writes/locking, and forked-tab ownership.

## Capabilities

### New Capabilities
- `tab-namer`: Automatic Herdr tab title naming for Claude Code and Antigravity sessions, covering rename cadence and retry, tab ownership preservation (including fresh sessions and forked tabs), and concurrency-safe state persistence.

### Modified Capabilities
<!-- None; existing cellar specs are unchanged. -->

## Impact

- `packages/tab-namer/hooks/tab-namer.sh`
- `packages/tab-namer/README.md`
- `packages/tab-namer/test/tab-namer.test.sh`
- No changes to `./cellar`, `claude-hooks.json`, `agy-hooks.json`, or Herdr keybindings.
