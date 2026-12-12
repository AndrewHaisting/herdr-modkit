# Design

## Context

`glance.js` renders `buildSidebarPools` (expanded) and `buildSidebarRows` (rail) in the builders' fixed order, as plain flex children. The first pool's name line also carries the status label and refresh button. `evaluateLimit` already gives each window `pct` and `evenPct` (`null` when there is no reset time) and an `expired` flag. Herdr mods can animate `opacity | width | height | left | top` natively with `.transition(prop, { duration, easing })` on an element with a stable `.id`. The installed guide forbids redraw-timer animation.

## Goals / Non-Goals

**Goals:**
- Use pure, unit-testable ordering in `pace.js`, with the view holding only the previous order.
- Slide rows to their new slots with no jump, and keep the controls fixed.

**Non-Goals:**
- Sorting the dashboard's quota rulers.
- Animating rows that are added or removed (they appear and disappear as today).
- Persisting the order across reloads. A fresh view sorts strictly.

## Decisions

### Headroom = min over windows of `evenPct − pct`
A pool is usable only while every window has room, so the tighter window decides. Other options I considered:
- **Average over windows.** It hides a nearly exhausted 5h window behind a roomy week.
- **Weekly only.** It ignores a 5h lockout, which is the more common blocker.

Expired windows count as `0` (a fresh window starts at pace). Windows with no reset time are skipped because they have no pace reference.

### Tiers before headroom
The tiers are fresh-known, fresh-unknown, fresh-out, then stale (with the same tiers inside it). An out pool or a stale reading should never be first, however much headroom its numbers claim.

### Hysteresis via a margin insertion pass
`orderGlancePools(pools, prevIds, margin = 3)` works in these steps:
1. Seed the order with the previous ids that still exist, then append new pools in canonical order.
2. Run an insertion pass: an item moves up past its neighbour if its tier is better, or if it is in the same tier and its headroom exceeds the neighbour's by more than `margin`.

With no `prevIds` it does a plain stable sort by `(tier, -headroom)`. A comparator that treats near values as equal is not transitive and would make `Array.sort` unpredictable. The insertion pass is deterministic and fast with at most 4 items. `evenPct` drifts every minute, so without the margin two close pools would swap back and forth on each poll.

`orderGlanceRows(rows, orderedPoolIds)` sorts rail rows by the pool order, because the rows share ids with the pools. The view keeps `this.order` (ids) and passes it back each time the limits view is rebuilt.

### Absolute fixed-pitch slots + native `top` transition
Each pool (and rail row) becomes an absolutely positioned child of a `relative` list with an explicit height:
- The element keeps a stable id (`aug-pool-<id>`, `aug-rail-<id>`).
- It is placed with `.top(index * PITCH)` and `.transition("top", { duration: 350, easing: "ease-in-out" })`.
- The pitches are fixed and derived from the existing row metrics:
  - Expanded: `PITCH = 60`, which is the name line (18) + gap (5) + window (15 + 5 + 5) + list gap (12).
  - Rail: `PITCH = 18`, which is the row (13 + 2) + gap (3).
- The list height is `n * PITCH − gap`, so `on_size_change` block fitting still works.

Other options I considered:
- **FLIP-style offset tracking in JS.** It needs measured positions and timers.
- **Opacity crossfade.** It reads as a flash, not a slide, which the user ruled out.

The fixed pitches are already true today because every row has fixed-height parts.

### Controls as a pinned overlay
The status label and refresh button render in an absolute layer at the top-right of the list, at `top: 0`, height 18, inside the list. They are not children of a pool, so they never move during a reorder. The pool in slot 0 gets right padding on its label, wide enough for the controls, so the two cannot overlap. The padding moves with the slot, not with the pool. Labels are short ("AGY 3P" at most), so truncation rarely triggers.

## Risks / Trade-offs

- [The `top` transition may not fire if Herdr keys motion state on something other than the element id] → Keep ids stable per pool and verify by watching a real reorder in the running app. If it does not fire, fall back to `.spring("top")` with `damping: 1`.
- [A first render with a stored previous order could animate from `top: 0`] → No order is persisted, and initial targets have no prior value, so nothing animates on mount.
- [Fixed pitches drift if row metrics change later] → Pitch constants sit next to the row builders, with a comment tying them together.
- [A 3-point margin can hold a slightly worse pool on top for a while] → That is intended: it trades exactness for calm. The margin is a single constant.
