# Tasks

## 1. Pure helpers (`pace.js`)

- [x] 1.1 Add `fmtResetShort(resets, now)` and unit-test the countdown, weekday, and `—` forms in `test/usage.test.mjs`; verify with `node --test packages/agent-usage-gui/test/*.test.mjs`.
- [x] 1.2 Add `buildSidebarPools(limits, now)` with both windows per pool and the same order, 3P visibility, and stale rules as `buildSidebarRows`; unit-test both windows, `null` windows, Codex `windowMs`, 3P visibility, and stale flags; verify the test suite passes.

## 2. Expanded sidebar (`glance.js`)

- [x] 2.1 Replace `renderExpanded` with the Variant H layout (name line, side-by-side 5h/7d halves with header and bar, per-half tooltip, stale dimming, refresh button and working count on the first name line), keep the empty/error state, click-to-open and hover background; verify `herdr-app check packages/agent-usage-gui/mods/agent-usage-gui` passes.
- [x] 2.2 Update the README's widget description and example `size.px`; verify the README matches the new layout.

## 3. Integration

- [x] 3.1 Render the widget live in Herdr from a non-hidden copy of the mod and check it with `herdr-app shot` (two and three pools, refresh button, click opens dialog).

## Workflow follow-up

- Archive this change as the last commit of the PR once the human agrees it is done. Archiving needs the baseline change `spec-v0-agent-usage-gui` archived first, since this change's MODIFIED deltas target requirements that baseline adds.
- After merge, restore the live setup from the prototype: point the `agent-usage-gui` block in `~/.config/herdr-app/layouts/andy.json` back at `agent-usage-gui` with a height that fits (about 136px for two pools), then delete `~/.config/herdr-app/mods/agent-usage-gui-proto/`.
