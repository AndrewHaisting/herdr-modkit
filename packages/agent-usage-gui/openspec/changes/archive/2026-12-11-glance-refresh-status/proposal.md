# Proposal

## Why

The sidebar glance (`agent-usage-gui` with `props.role === "side"`) currently hides its relative last-updated timestamp until limits are more than 5 minutes old and runs background 60-second polls completely silently. As a result, users glancing at the sidebar cannot tell at a glance when limits were last refreshed or whether an automatic background refresh is currently in flight.

## What Changes

- **Always show relative last-refresh time in expanded sidebar:** Remove the 5-minute hiding threshold so the first pool's name line always displays the relative last-updated time (`just now`, `1m ago`, `7m ago`, etc.) beside the refresh button once limits are loaded.
- **Show a subtle refreshing state during background polls:**
  - In **expanded mode**, replace the relative timestamp slot with dim `"Refreshing…"` text while any poll (background or manual) is in flight. Keep the refresh icon static during background polls and reserve the spinning icon for explicit manual refresh clicks.
  - In **collapsed rail mode** (where there is no room for inline status text), gently pulse the static refresh icon's opacity during background polls while keeping the spinner reserved for manual refresh clicks.
  - In **both modes**, update the refresh button tooltip to `"Refreshing usage…"` while any poll is in flight, and trigger a re-render when a background poll starts so the refreshing state is visible.
- **No change to the full usage dialog (`main.js`):** Only the sidebar preview pane (`glance.js`) and its formatting helpers (`pace.js`) change.

## Capabilities

### New Capabilities

### Modified Capabilities
- `usage-ui`: Update sidebar widget data lifecycle, collapsed rail layout, and expanded controls requirements to always show the relative last-updated time once loaded and surface a subtle refreshing state during background polls (text in expanded mode, pulsing opacity in rail mode, and tooltip in both) while reserving the spinner for manual refreshes.

## Impact

- `packages/agent-usage-gui/mods/agent-usage-gui/pace.js`: Replace the 5-minute-gated `sidebarAgo` with `sidebarStatus(limitsAt, now, refreshing)` and update `refreshTooltip` parameter naming for clarity.
- `packages/agent-usage-gui/mods/agent-usage-gui/glance.js`: Notify on background poll start, render `sidebarStatus` in `appendControls`, pass in-flight state to `refreshTooltip`, and add subtle opacity pulse on the rail refresh icon during background polls.
- `packages/agent-usage-gui/test/usage.test.mjs`: Update unit tests for `sidebarStatus` and `refreshTooltip`.
- `packages/agent-usage-gui/mods/agent-usage-gui/main.js`: Out of scope / unchanged.
