# Proposal

## Why

The sidebar glance always lists agents in a fixed order (Claude, Codex, AGY, AGY 3P), so answering "which agent should I use right now?" means reading every bar and comparing each one to its pace tick. The glance should answer that at a glance: the agent with the most room under its pace goes on top.

## What Changes

- Order glance pools (expanded) and rows (rail) by **pace headroom**: how far a pool's used percentage sits below its even-pace percentage. A pool's headroom is the headroom of its tighter window (5h or 7d), so a pool is only as good as its most constrained window.
- Pools that cannot be used now sink: a window at `100%` puts its pool below every pool that still has room, and stale pools sit below fresh ones.
- Add hysteresis so near-ties don't flap: a pool only overtakes the pool above it when its headroom is ahead by more than a small margin (3 percentage points). Otherwise the previous order is kept.
- Animate reorders: when pools change places, each row slides smoothly to its new slot (native `top` transition, ease-in-out, about 350 ms) instead of jumping.
- Keep the status label and refresh button pinned to the top line of the expanded glance, whichever pool is first, so the controls never move when the order changes.
- The rail shows the top 3 rows in the same headroom order.
- The dashboard's quota rulers keep their fixed order (out of scope).

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `quota-pace`: adds the pace-headroom score and the hysteresis-stable glance ordering of pools and rows.
- `usage-ui`: the rail and expanded glance render in headroom order and animate reorders. The expanded glance's controls stay on the top line instead of following the first pool.

## Impact

- `mods/agent-usage-gui/pace.js`: new pure helpers for headroom and ordering. The builders keep their canonical order.
- `mods/agent-usage-gui/glance.js`: keeps the previous order, lays rows out in fixed-pitch absolute slots with `top` transitions, and moves the controls into a pinned overlay.
- `test/usage.test.mjs`: unit tests for headroom and ordering.
- Interacts with the open `dashboard-sections-and-naming` change, which renames `buildSidebarPools` and the other builders. This change adds new functions and leaves the existing builders' names and behaviour alone, so either change can land first.
