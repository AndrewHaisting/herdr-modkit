# Proposal

## Why

The expanded sidebar glance shows a last-updated timestamp on the first pool's line all the time, usually `just now` or `1m ago`. The sidebar polls limits every 60 seconds, so that label nearly always says the data is fresh, which is just noise. It's only worth showing when the data has actually gone stale.

## What Changes

- The expanded sidebar's first pool line hides the last-updated timestamp unless limits were last updated more than 5 minutes ago. When it does show, it uses the same `fmtAgo` text as now (for example, `7m ago`, `2h ago`).
- No change to the refresh button tooltip: it still includes the relative last-updated time, `just now` included.
- No change to the rail (compact) layout or the dialog header.

## Capabilities

### New Capabilities

### Modified Capabilities
- `usage-ui`: the sidebar expanded controls requirement now shows the last-updated timestamp only when limits are more than 5 minutes old.

## Impact

- `packages/agent-usage-gui/mods/agent-usage-gui/glance.js`: `appendControls` shows the timestamp only past the 5-minute threshold.
- `packages/agent-usage-gui/mods/agent-usage-gui/pace.js`: a small exported helper (or constant) for the threshold so it can be tested.
- `packages/agent-usage-gui/test/usage.test.mjs`: tests for the threshold.
