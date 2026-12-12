# Spec Delta

## ADDED Requirements

### Requirement: Pool pace headroom
Each glance pool SHALL have a pace headroom equal to the smallest headroom among its scorable windows. A window's headroom is its even-pace percentage minus its used percentage, in percentage points (positive means under pace). The following rules apply:
- A window whose reset time has passed SHALL count as a fresh window with headroom `0`.
- A window with no reset time SHALL NOT count toward headroom.
- A pool SHALL be **out** when any window that has not reset is at `100%` or more used.
- A pool SHALL have **unknown** headroom when it is not out and none of its windows count toward headroom.

#### Scenario: Tighter window decides
- **WHEN** Claude's 7d window is `20%` used at `40%` even pace and its 5h window is `50%` used at `30%` even pace
- **THEN** Claude's headroom is `-20` (from the 5h window)

#### Scenario: Reset window counts as fresh
- **WHEN** a pool's 5h window reset time has passed and its 7d window is `10%` used at `30%` even pace
- **THEN** the pool's headroom is `0`

#### Scenario: Exhausted window marks the pool out
- **WHEN** Codex's short window is `100%` used and has not reset
- **THEN** Codex is out regardless of its weekly headroom

### Requirement: Glance ordering by pace headroom
The glance SHALL order pools by tier first and then by headroom, highest first. Tiers in order are:
1. Fresh pools with known headroom
2. Fresh pools with unknown headroom
3. Fresh pools that are out
4. Stale pools, ordered among themselves by the same three tiers

Within a tier, the order SHALL be stable against near-ties. Starting from the previous order, a pool SHALL move above a neighbour only when its headroom exceeds that neighbour's by more than `3` percentage points. Pools without a previous position SHALL start in canonical order (Claude, Codex, AGY, AGY 3P). With no previous order, pools SHALL be sorted strictly by tier and headroom, with ties kept in canonical order. The rail rows SHALL use the same order as the pools.

#### Scenario: Agent furthest under pace is first
- **WHEN** Claude has headroom `-5`, Codex `+18`, and AGY `+4`, with no previous order
- **THEN** the glance order is Codex, AGY, Claude

#### Scenario: Near-tie keeps previous order
- **WHEN** the previous order is Claude, Codex and Codex's headroom is `2` points higher than Claude's
- **THEN** the order stays Claude, Codex

#### Scenario: Clear lead overtakes
- **WHEN** the previous order is Claude, Codex and Codex's headroom is `6` points higher than Claude's
- **THEN** the order becomes Codex, Claude

#### Scenario: Out and stale pools sink
- **WHEN** Claude is out, AGY is stale with headroom `+40`, and Codex has headroom `-10`
- **THEN** the glance order is Codex, Claude, AGY
