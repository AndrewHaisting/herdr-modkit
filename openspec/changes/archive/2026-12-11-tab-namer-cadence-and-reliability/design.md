# Design

## Context

`packages/tab-namer/hooks/tab-namer.sh` is a single bash script invoked by both Claude Code (`UserPromptSubmit`, `Stop`) and Antigravity (`PreInvocation`, `Stop`). It forks into the background so it never blocks a turn, reads the session transcript, calls a fast model (`claude -p --model haiku` or `agy --model gemini-4-hydrogen-low -p`), and renames the Herdr tab via `herdr-app do tab.rename`. See `proposal.md` for motivation.

## Goals / Non-Goals

**Goals:**
- Update titles on prompt 1 (immediately) and every 3 prompts thereafter (`4, 7, 10, ...`) with automatic retry on the next prompt if a rename fails.
- Prevent state file corruption and duplicate back-to-back model calls when early-hook and `Stop` runs overlap on fast turns.
- Allow fresh sessions and `fork-session` tabs (`"... (fork)"`) to receive fresh titles while keeping manually named tabs sticky.

**Non-Goals:**
- Changing hook registration manifests (`claude-hooks.json`, `agy-hooks.json`) or `./cellar`.
- Changing the model prompt template, default models, or `rules.txt` override mechanism.
- Automatically mutating a user's local `~/.claude/settings.json` to remove legacy pre-cellar hooks (users remove any old standalone `~/.claude/hooks/herdr-tab-namer.sh` entry manually).

## Decisions

### 1. Delta-3 cadence (`last_count == 0 || (count - last_count) >= 3`)
- **Choice**: Replace `case "$count" in 1|2) ;; *) [ $((count % 2)) -eq 0 ] || return ;; esac` with a delta check: proceed when `last_count == 0` OR `(count - last_count) >= 3`.
- **Rationale**: Gives the exact `1, 4, 7, 10, ...` cadence when everything succeeds, while naturally retrying on prompt 2 (or the very next prompt) if prompt 1 or a prior refresh failed (rate limit, timeout, interrupted turn).
- **Alternative considered**: `count % 3 == 0`. Rejected because a failed prompt-1 call would wait until prompt 3 instead of retrying on prompt 2, and a failed prompt-3 call would wait until prompt 6.

### 2. Per-session lock using `mkdir` with stale-lock recovery
- **Choice**: Acquire `$STATE/$session.lock` via atomic `mkdir` at the start of `run()`, releasing it via `trap` on exit/return. If `mkdir` fails, check if the lock directory is older than 60 seconds (`find "$lock" -maxdepth 0 -mmin +1` or mtime check); if stale, remove it and retry `mkdir` once; otherwise exit immediately.
- **Rationale**: Portable POSIX shell primitive (works on macOS and Linux without `flock`), prevents overlapping `UserPromptSubmit`/`PreInvocation` and `Stop` runs on fast turns from racing into two model calls or corrupting state.
- **Alternative considered**: `flock`. Not available by default on macOS without extra tooling.

### 3. Atomic state writes via `mktemp` + `mv`
- **Choice**: Add a small `atomic_write` helper that writes JSON to `mktemp "$STATE/.tmp.XXXXXX"` and `mv`s it onto `$sf` or `$tf`.
- **Rationale**: Eliminates partial/interleaved reads when another process reads `<session>.json` or `tab-<id>.json` concurrently (which previously produced `24\n0` and broke bash integer comparisons).

### 4. Recognize ` (fork)` suffix as auto-overwritable
- **Choice**: Add `"$tab_name" == *" (fork)"` to the tab-ownership eligibility check in `tab-namer.sh`.
- **Rationale**: `packages/fork-session` names newly forked tabs `<old name> (fork)` without writing to `tab-namer`'s state directory. Recognizing the suffix lets `tab-namer` seamlessly take ownership of forked tabs on their next update without coupling `fork-session` to `tab-namer`'s internal state files.
- **Alternative considered**: Having `fork-session` write `tab-<id>.json`. Rejected to keep packages decoupled.

## Risks / Trade-offs

- **Lock contention on fast prompt-1 turns**: If `UserPromptSubmit`/`PreInvocation` is still running when `Stop` fires on prompt 1, `Stop` will skip because the lock is held. That's the desired behavior — the early hook is already naming prompt 1. If the early hook subsequently fails, `last_count` remains `0` and prompt 2's `Stop` will retry.
- **Manually naming a tab ending in ` (fork)`**: A user who intentionally names a tab with a literal ` (fork)` suffix would have it overwritten. Acceptable edge case given how rare that is vs. `fork-session` usage.
