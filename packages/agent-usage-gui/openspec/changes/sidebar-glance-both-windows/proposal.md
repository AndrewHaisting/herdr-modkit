# Proposal

## Why

The expanded sidebar widget shows one row per agent with only the more urgent quota window, and shows a reset time only in a one-line footer for the most urgent row. At a glance you can't see both the 5-hour and 7-day amounts for every agent, or when each one resets. A throwaway prototype compared 11 layouts and the human picked "Variant H", which shows both windows side by side for every agent.

## What Changes

- The expanded sidebar (width ≥ `160px`) shows, for each agent pool, a name line and below it the 5h and 7d windows side by side. Each window has a tag, a colour-coded percentage, a reset label, and a bar with an even-pace tick.
- The reset label is always shown: a countdown under 24 hours (`2h 27m`), otherwise weekday and clock (`Wed 17:00`). A missing window shows `—` with an empty track.
- Each window has a tooltip with its used %, even pace, projected % at reset, and reset time.
- The refresh button and the pulsing count of working agents move to the right end of the first agent's name line.
- **BREAKING (UI):** The footer forecast line and the hover-to-preview behaviour are removed. Colour is the only on-pace signal, as in the chosen design.
- A new pure helper builds the sidebar pools with both windows evaluated, using the same pool order, 3P visibility, and stale rules as today's sidebar rows.
- The collapsed rail (width < `160px`) is unchanged. It still shows the more urgent window per agent.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `usage-ui`: "Sidebar expanded layout" changes from rows + footer to per-pool name line + side-by-side 5h/7d windows.
- `quota-pace`: adds a requirement for sidebar pools with both windows evaluated; "Sidebar urgent window selection" now applies to the collapsed rail only.

These capabilities are defined by the unarchived baseline change `spec-v0-agent-usage-gui`, so `openspec/specs/` is still empty. This change's deltas are written against that baseline.

## Impact

- `mods/agent-usage-gui/pace.js`: new `buildSidebarPools` and `fmtResetShort`.
- `mods/agent-usage-gui/glance.js`: `renderExpanded` rewritten. `renderRail` and data lifecycle unchanged.
- `test/usage.test.mjs`: tests for the new helpers.
- `README.md`: example sidebar block height.
- The human's layout (`~/.config/herdr-app/layouts/andy.json`) needs a taller `agent-usage-gui` block: about 60px per agent.
