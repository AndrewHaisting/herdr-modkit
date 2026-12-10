# Design

## Context

The design was settled in a throwaway prototype (branch `worktree-usage-glance-prototype`, `prototype-glance/HANDOFF.md`). Its code was written for speed and has no tests, so this change rewrites Variant H instead of copying it. `buildSidebarRows` and `pickUrgentWindow` stay because the collapsed rail still uses them.

## Goals / Non-Goals

**Goals:**
- Match the prototype's Variant H layout: name line, then 5h and 7d halves side by side.
- Keep the widget's existing behaviour that the spec requires: refresh button, click-to-open dialog, hover background, stale dimming, empty/error state.

**Non-Goals:**
- Rail mode changes.
- Verdict text ("on pace", "runs out in…"). The human looked at verdict-led variants and chose H without them.
- Changing the human's live layout file in this PR. The block height is noted for them to set.

## Decisions

- **New `buildSidebarPools` rather than reworking `buildSidebarRows`.** The rail needs one urgent window per agent and the expanded view needs both. Two small pure functions keep each simple. They share the pool order and visibility rules, so tests assert matching ids.
- **`fmtResetShort` in `pace.js`.** The existing `fmtReset` uses a 36h cutoff with an `in` prefix, which is too long for the half-width header. A separate pure formatter is testable and leaves the dialog's wording alone.
- **Refresh button and working count on the first name line.** The handoff suggested this. It keeps the controls without adding a row, and the name line has spare width.
- **Per-half tooltip instead of footer forecast.** The footer added a line of height and verdict text the design dropped. A tooltip keeps the detail one hover away with no clutter.
- **Layout constants from the prototype:** pool gap 12, `py(2)`, icon 13, label size 12, halves `pl(19)` with gap 22, header height 15, tag size 10.5, percent mono 12 semibold, reset mono 10.5, bar height 5 with a 2px tick of bar height + 4. Horizontal padding stays `px(14)` as today.

## Risks / Trade-offs

- [Taller widget: about 60px per pool instead of 18px] → The block height lives in the human's layout. The README example and the PR description give the new height (about 130px for two pools, 190px for three).
- [Narrow sidebars (160–200px) squeeze the reset label] → The reset label truncates. Below 160px the rail takes over.
- [No hover-to-preview footer] → Tooltips give the same detail per window.
