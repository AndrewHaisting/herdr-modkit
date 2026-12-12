# Tasks

## 1. Headroom ordering in pace.js

- [x] 1.1 Add `poolHeadroom(pool)` to `pace.js`. It returns `{ tier, headroom }`, where headroom is the min over windows of `evenPct − pct`, an expired window counts as 0, a window without a reset is skipped, out means a non-expired window at ≥100, and stale pools shift to the lower tier group. Verify with unit tests in `test/usage.test.mjs` covering every "Pool pace headroom" scenario.
- [x] 1.2 Add `orderGlancePools(pools, prevIds, margin = 3)` (strict sort with no previous order, margin insertion pass otherwise) and `orderGlanceRows(rows, orderedIds)`. Verify with unit tests for every "Glance ordering by pace headroom" scenario, including near-tie, clear lead, new-pool append, and out/stale sinking, by running `node --test test/`.

## 2. Glance rendering and animation

- [x] 2.1 In `glance.js`, keep `this.order`, and in `setLimitsView` order the pools and rows through the new helpers. Verify with `herdr-app check` on the mod.
- [x] 2.2 Render expanded pools and rail rows as absolutely positioned fixed-pitch slots (expanded pitch 60, rail pitch 18) in a `relative` list of explicit height. Give each slot a stable id and `.transition("top", { duration: 350, easing: "ease-in-out" })`. Verify that the block height still fits the content, by running the app and checking the sidebar.
- [x] 2.3 Move the status label and refresh button into a pinned top-right overlay, and pad the slot-0 label so they don't overlap. Verify that the controls stay put and the refresh button still forces a refresh without opening the dashboard.
- [x] 2.4 End-to-end check in the running Herdr app. Force a reorder (for example, temporarily flip the margin or the sign of the score with a scratch edit, then revert it) and confirm that rows slide smoothly in both expanded and rail modes.

## Workflow follow-up

- Independent verification by a fresh koi against the delta specs.
- Archive the change as the last commit of the PR, once the user agrees the work is done.
