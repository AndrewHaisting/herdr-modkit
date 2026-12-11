# Design

## Context

`Glance` in `packages/agent-usage-gui/mods/agent-usage-gui/glance.js` renders the sidebar preview widget in two layouts: expanded (`width >= 160px`) and collapsed rail (`width < 160px`). It already tracks two booleans during `poll(cx, force)`:

- `this.refreshing`: true while any `--limits` poll (init, 60s background, or manual) is in flight, guarded by `pollInFlight(now)` (30s stuck-poll timeout).
- `this.manualRefreshing`: true only when the user clicked the refresh button (or upgraded an in-flight background poll to `pendingForce`).

Previously:
- `poll()` only called `cx.notify()` at start when `force` was true, so background polls never re-rendered the UI on start.
- `appendControls()` called `sidebarAgo(this.limitsAt, now)`, which returned `""` unless `now - limitsAt > 5 * 60_000`.
- `refreshButton()` passed `this.manualRefreshing` to `refreshTooltip()`, so background polls were invisible in both the UI and tooltip.

## Goals / Non-Goals

**Goals:**
- Always show the relative last-refresh timestamp (`fmtAgo`) beside the refresh button in the expanded sidebar once limits have loaded.
- Surface a subtle, non-distracting refreshing state for background polls in both expanded mode (`"Refreshing…"` in the timestamp slot) and collapsed rail mode (gentle opacity pulse on the static refresh icon), plus `"Refreshing usage…"` in the refresh button tooltip in both modes.
- Keep the spinning refresh icon (`spinner.svg`) strictly for manual refresh clicks.
- Preserve the 30-second stuck-poll guard (`pollInFlight`) so a dropped background poll never pins `"Refreshing…"` or the rail pulse.

**Non-Goals:**
- Modifying the full usage dialog (`main.js`).
- Adding a high-frequency timer (e.g. 1-second tick) to the sidebar; the existing 60-second poll timer and render cycle are sufficient for minute-level `fmtAgo` labels.
- Changing how `pendingForce` upgrades an in-flight background poll when the user clicks Refresh.

## Decisions

- **Replace `sidebarAgo` with `sidebarStatus(limitsAt, now, refreshing = false)` in `pace.js`.**
  - When `refreshing` is true, returns `"Refreshing…"`.
  - Otherwise, when `limitsAt` is a finite positive number, returns `fmtAgo(limitsAt, now)` with no 5-minute threshold.
  - Otherwise returns `""`.
  - Keeping this pure in `pace.js` makes all state transitions (`unloaded`, `just now`, `1m ago`, `7m ago`, `Refreshing…`) directly unit-testable without GPUI.

- **Unconditionally notify on poll start in `Glance.poll()`.**
  - Changing `if (force) cx.notify();` to `cx.notify();` ensures the sidebar immediately transitions to the refreshing state when an init or 60-second background poll begins, and transitions back when `finally` calls `cx.notify()`.

- **Distinct visual feedback for background vs. manual refresh.**
  - **Expanded mode:** `appendControls()` renders `sidebarStatus(this.limitsAt, now, inFlight)` in dim `10.5px` text right before the refresh button. During a background poll, the slot reads `"Refreshing…"` while the refresh button stays the static `refresh.svg` (still clickable to trigger a forced refresh). During a manual click, the slot reads `"Refreshing…"` and the button shows the spinning `spinner.svg`.
  - **Collapsed rail mode:** `renderRail()` has no horizontal room for `"Refreshing…"` text, so `refreshButton(t, now, { rail: true })` applies `.loop("opacity", { from: 0.35, to: 1, period: 1400 })` to the static `refresh.svg` during a background poll (matching the existing `loop("opacity", ...)` pattern in `main.js`), and uses the spinning `spinner.svg` on manual click.
  - **Tooltip (both modes):** `refreshTooltip(this.limitsAt, now, inFlight)` returns `"Refreshing usage…"` whenever any poll is in flight, and `"Refresh usage limits · updated <ago>"` when idle with loaded limits.

- **Stuck-poll safety.**
  - Evaluating `const inFlight = this.pollInFlight(now)` before rendering ensures that if a poll task is dropped for > 30s, `inFlight` becomes `false`, clearing both `"Refreshing…"`, the rail opacity pulse, the tooltip, and any manual spinner.

## Risks / Trade-offs

- **Timestamp freshness between polls:** Because `glance.js` polls every 60 seconds (and skips polling while the window is inactive/hidden), the relative label updates on each poll start/finish and on any sidebar re-render (e.g. hover/focus/shared sync). When the window is active, it will typically show `just now`, briefly `Refreshing…`, then `just now` again; if a poll fails or the window was inactive, it will show `2m ago`, `7m ago`, etc.
- **Breaking rename of `sidebarAgo`:** Only `glance.js` and `test/usage.test.mjs` import `sidebarAgo`, so replacing it with `sidebarStatus` is contained within the package.
