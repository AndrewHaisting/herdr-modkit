# Proposal

## Why

`agent-usage-gui` v0 implements local quota collection, pace forecasting, historical usage aggregation, a sidebar widget, and a full usage dashboard for Claude Code, Codex, and Antigravity (`agy`), but none of its behavior is written down as OpenSpec requirements yet. Setting up `packages/agent-usage-gui/openspec/` and recording the v0 baseline before further changes land establishes a clear contract for future work and gives `cellar-openspec-gui` real specs to display for this package.

## What Changes

- Initialize `packages/agent-usage-gui/openspec/` with the `spec-driven` schema.
- Record the v0 behavior of `agent-usage-gui` across four capabilities as they exist today, with no changes to mod code.
- Document known v0 quirks and edge cases in `design.md` as follow-up items rather than silently fixing or canonizing them.
- Outline verification tasks (automated tests in plain Node plus manual checks in Herdr) to confirm the v0 baseline matches these specs before archiving.

## Capabilities

### New Capabilities

- `usage-collection`: Scanning local quota readings and transcript logs across Claude Code, Codex, and Antigravity (`agy`), deduplicating streamed/resumed/forked events, normalizing project paths across worktrees, estimating API costs, and emitting a versioned JSON document via CLI flags (`--limits`, `--force`, `--no-agy`, `--home`, `--state` / `--no-state`).
- `quota-pace`: Evaluating weekly and short/5-hour quota windows into pace levels (`ok`, `tight`, `hot`, `out`), even-pace markers, damped burn projections, run-out forecasts, sidebar window selection, and dialog quota rulers (including conditional visibility for Antigravity's 3P pool).
- `usage-aggregation`: Preparing collected usage data for interactive analysis — project normalization and disambiguation, time-range bucketing (`24h`, `7d`, `30d`, `All`), agent and project filtering, model name formatting, top sessions, and a 26-week activity heatmap.
- `usage-ui`: Herdr integration and UI behavior for both the compact sidebar widget (`props: { role: "side" }`, expanded and collapsed rail modes, shared/snapshot state, 60s background polling) and the full usage dialog (`Cmd+Shift+U`, palette command, keyboard shortcuts, quota cards, stacked bar chart, 3-column breakdown with space jump, and heatmap).

### Modified Capabilities

None. The package has no specs yet.

## Impact

- Adds `packages/agent-usage-gui/openspec/` (config, this change, and main specs upon archive).
- Specified code: `mods/agent-usage-gui/collect.mjs`, `mods/agent-usage-gui/pace.js`, `mods/agent-usage-gui/reduce.js`, `mods/agent-usage-gui/glance.js`, `mods/agent-usage-gui/main.js`, `mods/agent-usage-gui/mod.json`, and `keys.json`.
- No runtime or mod code changes in this first pass.
