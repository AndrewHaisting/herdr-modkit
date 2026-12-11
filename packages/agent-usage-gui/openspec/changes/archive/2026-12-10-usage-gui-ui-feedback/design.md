# Design

## Context

See `proposal.md` for motivation and `specs/usage-ui/spec.md` for behavioral requirements. All changes are localized to `packages/agent-usage-gui/mods/agent-usage-gui/glance.js` (plus unit tests in `packages/agent-usage-gui/test/usage.test.mjs`). `main.js` (the full dialog overlay) is explicitly unchanged.

## Goals / Non-Goals

**Goals:**
- Prevent background `--limits` polls from showing the refresh spinner on incidental re-renders while still preventing concurrent polls.
- Show when limits were last refreshed via an inline dim relative timestamp in expanded mode and in the refresh button tooltip in both expanded and rail modes.
- Remove the working-agent dot, count, and `agents` import from `glance.js`.
- Give the sidebar widget comfortable bottom padding in both expanded and rail modes.

**Non-Goals:**
- Changing the 60-second poll interval or `collect.mjs` caching/timeouts.
- Modifying `main.js` (including its dialog header `working` badge).
- Changing user-managed Herdr layout block heights in `~/.config/herdr-app/layouts/`.

## Decisions

### 1. Separate `manualRefreshing` from `refreshing`
- **Choice:** Keep `this.refreshing` as the concurrency guard for `poll()`, and add `this.manualRefreshing` (set `true` only when `force === true` and cleared in `finally`). `refreshButton()` checks `this.manualRefreshing` to decide whether to render `spinner.svg`.
- **Edge case:** If the user clicks refresh while a silent background poll is already in flight (`this.refreshing === true && !this.manualRefreshing`), the click handler would currently no-op and feel unresponsive. Instead, record a `this.pendingForce` flag (or promote/chain a forced poll right after the in-flight poll completes) and set `this.manualRefreshing = true` immediately with `cx.notify()` so the click always gives immediate visual feedback and runs `--force`.
- **Alternative considered:** Removing `this.refreshing` on background polls — rejected because overlapping `collect.mjs` processes would still be possible.

### 2. Last-refresh formatting and freshness
- **Choice:** Reuse `fmtAgo(this.limitsAt, now)` from `./pace.js` when `this.limitsAt > 0`.
  - In expanded mode, render `fmtAgo(this.limitsAt, now)` in `text_size(10.5)` + `text_color(t.dim)` right before `this.refreshButton(t)` on the first pool's name line.
  - Extract a small pure helper (e.g., `refreshTooltip(limitsAt, now, manualRefreshing)`) so both `glance.js` and `test/usage.test.mjs` can share and verify the tooltip wording: `"Refreshing usage…"` when `manualRefreshing`, `"Refresh usage limits · updated <ago>"` when `limitsAt > 0`, and `"Refresh usage limits"` otherwise.
- **Freshness:** `Glance` already polls every 60s and calls `cx.notify()` in `poll()`'s `finally` block, and `syncShared()` updates `this.limitsAt` when the dialog publishes newer limits, so the minute-granularity `fmtAgo` readout stays current without adding another timer.

### 3. Remove working-agent code from `glance.js`
- **Choice:** Remove `agents` from the `herdr` import in `glance.js`, remove the `agents().filter(...)` check and dot/count children, and simplify `appendControls(t, line, now)` to append the optional `fmtAgo` label and `this.refreshButton(t, now)`.

### 4. Asymmetric bottom padding in `glance.js`
- **Choice:**
  - `renderExpanded`: change outer `wrap` from `.py(6)` to `.pt(6).pb(14)` (keeping `list`'s `.py(2)` for `8px` top / `16px` bottom total). Because `wrap` uses `.size_full().justify_center()`, increasing `pb` shifts the centered content upward and reserves bottom space even when the layout block is tight.
  - `renderRail`: change `.pb(2)` to `.pb(8)`.

## Risks / Trade-offs

- [Tight user layout height] → Increasing `pb` from `6` to `14` uses `8px` more vertical space in fixed-height sidebar blocks. With 2 pools (`108px` content in `136px` block) or 3 pools (`168px` content in `196px` block), `24px` total vertical padding (`8px` top + `16px` bottom) still fits comfortably without clipping.
- [First pool name truncation] → Adding a short dim timestamp (`just now` / `2m ago`) on the first pool's name line takes ~45–55px, similar to the removed dot + count. The pool label already has `.flex_1().min_w(0).truncate()`, and `"Claude"` is short enough that it won't truncate at normal sidebar widths (`>= 160px`).
