# Proposal

## Why

The `agent-usage-gui` sidebar glance widget currently feels noisy and cramped: background 60-second polls expose a spinner on the refresh button whenever the sidebar re-renders, a pulsing yellow dot and bare number for working agents sit unexplained on the first agent's row, and the bottom of the widget sits too close to the lower edge of the sidebar block.

## What Changes

- **Silent background polls & last-refresh affordance**: Keep automatic background `--limits` polls silent (no spinner on the refresh button); only show the spinner during an explicit manual refresh click. Surface when limits were last updated via a subtle inline relative timestamp (e.g., `just now`, `1m ago`) beside the refresh button in expanded mode, and in the refresh button tooltip in both expanded and rail modes.
- **Remove working-agent indicator from sidebar glance**: Remove the pulsing `t.working` dot, working-agent count, and `agents` domain lookup from `glance.js`. Leave `main.js` (the full dialog header's `working` pill) untouched.
- **Increase sidebar bottom padding**: Add extra bottom padding to the expanded sidebar widget (`pt(6)` / `pb(14)` on the outer wrapper) and rail mode (`pb(8)`) so the bottom quota bar has clear breathing room.

## Capabilities

### New Capabilities

### Modified Capabilities
- `usage-ui`: Update sidebar widget controls, refresh feedback, and vertical padding requirements (silent background polling with spinner restricted to manual refreshes, inline and tooltip last-updated timestamp, removal of the sidebar working-agent dot/count, and increased bottom padding in expanded and rail layouts).

## Impact

- `packages/agent-usage-gui/mods/agent-usage-gui/glance.js`: Separate manual refresh state from background polling, add `fmtAgo` relative timestamp display and tooltip, remove `agents` import and working-agent dot/count rendering, and adjust expanded/rail bottom padding.
- `packages/agent-usage-gui/test/usage.test.mjs`: Add or update unit tests covering sidebar refresh/tooltip/padding helpers as applicable.
- `packages/agent-usage-gui/mods/agent-usage-gui/main.js`: Out of scope / unchanged.
