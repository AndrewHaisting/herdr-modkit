# Proposal

## Why

Two sidebar bugs. First, the refresh spinner could spin forever. If a `--limits` poll's task was dropped before its `finally` ran (for example across a script reload), `refreshing` stayed true. Every later poll was skipped, the limits froze, and a manual refresh click pinned the spinner. Second, Claude's 5h half showed `—` instead of a reset label right after a window rolled over. Claude limits come from the Claude Code statusline cache (`~/.claude/statusline/.usage-cache.json`), which only updates while Claude Code runs. Until then it holds the previous window's percentage with a reset time that has already passed. A bare `—` there looks like missing data.

## What Changes

- **Lost-poll recovery**: The sidebar widget treats a poll still in flight after 30 seconds (`EXEC_TIMEOUT_MS` + 10s) as lost. A lost poll no longer blocks new polls or keeps the spinner up. Each poll carries a sequence number, so a lost poll that finishes late never overwrites a newer poll's state.
- **Expired-window label**: `evaluateLimit` reports `expired: true` when a reading's reset time has passed. The expanded sidebar shows `reset` as that half's reset label and dims its percentage, fill and tick. Its tooltip says the percentage was the last reading and the new window hasn't been reported yet.

## Capabilities

### New Capabilities

### Modified Capabilities
- `usage-ui`: sidebar refresh lifecycle (lost-poll recovery) and sidebar window details (expired-window label and dimming).

## Impact

- `packages/agent-usage-gui/mods/agent-usage-gui/glance.js`: poll watchdog and sequence guard; expired-window rendering.
- `packages/agent-usage-gui/mods/agent-usage-gui/pace.js`: `expired` flag in `evaluateLimit`, `reset` in `fmtResetShort` for passed resets, expired tooltip text.
- `packages/agent-usage-gui/test/usage.test.mjs`: expired-window tests.
