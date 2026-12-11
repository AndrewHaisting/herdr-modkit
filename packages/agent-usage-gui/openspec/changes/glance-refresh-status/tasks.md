# Tasks

## 1. Sidebar status helper and tests

- [x] 1.1 Replace `sidebarAgo` in `packages/agent-usage-gui/mods/agent-usage-gui/pace.js` with an exported `sidebarStatus(limitsAt, now, refreshing = false)` that returns `"Refreshing…"` when `refreshing` is true, `fmtAgo(limitsAt, now)` whenever `limitsAt` is finite and positive (no 5-minute threshold), and `""` otherwise. Update `refreshTooltip(limitsAt, now, refreshing = false)` parameter naming to reflect any in-flight poll.
- [x] 1.2 Update `packages/agent-usage-gui/test/usage.test.mjs` to test `sidebarStatus` across idle fresh (`just now`, `1m ago`), older (`7m ago`, `3h ago`), unloaded (`""`), and refreshing (`"Refreshing…"` both with and without `limitsAt`), and confirm `refreshTooltip` returns `"Refreshing usage…"` when refreshing and `"Refresh usage limits · updated …"` when idle.

## 2. Sidebar glance UI updates

- [x] 2.1 Update `packages/agent-usage-gui/mods/agent-usage-gui/glance.js`:
  - Call `cx.notify()` unconditionally when starting a poll in `poll()` so background polls render the refreshing state immediately.
  - Use `sidebarStatus(this.limitsAt, now, inFlight)` in `appendControls()` (using `this.pollInFlight(now)` so stuck polls clear the status).
  - Pass `inFlight` to `refreshTooltip()` in `refreshButton()`, keep the spinner restricted to `manualRefreshing`, and in rail mode (`renderRail()`) apply a subtle opacity pulse (`loop("opacity", { from: 0.35, to: 1, period: 1400 })`) to the static refresh icon while a background poll is in flight.
- [x] 2.2 Run `node --test packages/agent-usage-gui/test/usage.test.mjs` and `herdr-app check` on the modified mod in the worktree and verify both pass.
