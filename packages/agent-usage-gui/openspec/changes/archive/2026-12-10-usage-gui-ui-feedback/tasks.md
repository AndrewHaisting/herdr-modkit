# Tasks

## 1. Silent Background Polls and Last-Refresh Affordance

- [x] 1.1 Add a pure `refreshTooltip(limitsAt, now, manualRefreshing)` helper in `packages/agent-usage-gui/mods/agent-usage-gui/pace.js` (or `glance.js`) using `fmtAgo`, and add unit tests in `packages/agent-usage-gui/test/usage.test.mjs` verifying refreshing, populated, and unloaded tooltip states (`node --test packages/agent-usage-gui/test/*.test.mjs`).
- [x] 1.2 Update `Glance` in `packages/agent-usage-gui/mods/agent-usage-gui/glance.js` to track `manualRefreshing` and `pendingForce` separately from `refreshing`, so background polls keep the static refresh icon while manual clicks spin immediately (including when clicked mid-background-poll) and run `--limits --force`; verify `herdr-app check` passes on the mod.
- [x] 1.3 Render the dim inline `fmtAgo(this.limitsAt, now)` label beside the refresh button on the first pool's name line in expanded mode and wire `refreshTooltip(...)` onto the refresh button in both expanded and rail modes; verify `herdr-app check` passes on the mod.

## 2. Remove Sidebar Working-Agent Indicator

- [x] 2.1 Remove the `agents` import and the pulsing `t.working` dot/count rendering from `packages/agent-usage-gui/mods/agent-usage-gui/glance.js` while leaving `main.js` unchanged; verify `glance.js` has no remaining `agents` or `working` references and `herdr-app check` passes.

## 3. Sidebar Bottom Padding

- [x] 3.1 Update `renderExpanded` in `packages/agent-usage-gui/mods/agent-usage-gui/glance.js` from `.py(6)` to `.pt(6).pb(14)` and `renderRail` from `.pb(2)` to `.pb(8)`; verify `herdr-app check` and `node --test packages/agent-usage-gui/test/*.test.mjs` both pass.

## Workflow follow-up

- Archive `usage-gui-ui-feedback` as the last commit on this branch once implementation is reviewed and accepted.
