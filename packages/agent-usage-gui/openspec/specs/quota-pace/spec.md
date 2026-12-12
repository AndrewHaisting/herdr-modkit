# quota-pace Specification

## Purpose

Evaluates quota window utilization into even-pace progress, damped burn projections, run-out forecasts, urgency levels, sidebar rows, and dialog quota rulers across Claude, Codex, and Antigravity.

## Requirements

### Requirement: Quota window projection and run-out forecast
`evaluateLimit(pct, resets, windowMs, now)` SHALL return `null` for non-numeric or non-finite `pct`. Otherwise it SHALL clamp `pct` to `[0, 100]`, compute `evenPct` from elapsed window time when `resets > now`, project full-window usage using `effElapsed = max(elapsed, windowMs * 0.15)` to damp early-window spikes, and set `runsOutAt` only when `elapsed >= windowMs * 0.15`, `pct >= 25`, and `projected > 100`.

#### Scenario: Early-window spike is damped
- **WHEN** 2% of a window has elapsed and `pct` is `10`
- **THEN** `projected` is damped using the 15% minimum elapsed floor and `runsOutAt` is `null`

#### Scenario: Sustained high burn predicts run-out time
- **WHEN** 50% of a weekly window has elapsed and `pct` is `70`
- **THEN** `projected` exceeds `100` (capped to `100` in the returned field) and `runsOutAt` is earlier than `resets`

### Requirement: Pace level classification and status wording
`evaluateLimit` SHALL classify `level` as `out` (`pct >= 100`), `hot` (`pct >= 90`, or `elapsed >= 15%` with `pct >= 35` and `projected >= 105`), `tight` (`pct >= 75`, or `elapsed >= 15%` with `pct >= 25` and `projected >= 85`, or `pct >= 35` and `pct - evenPct >= 20`), or `ok` otherwise. It SHALL also return status `words` and a numeric `danger` score for urgency ranking.

#### Scenario: Low usage early in a weekly window is on pace
- **WHEN** `evaluateLimit` is called with `pct: 15`, 5 days remaining in a 7-day window
- **THEN** `level` is `"ok"` and `runsOutAt` is `null`

#### Scenario: High usage or exhausted window
- **WHEN** `evaluateLimit` is called with `pct: 95` and 4 hours left in a 5-hour window
- **THEN** `level` is `"hot"`
- **WHEN** `evaluateLimit` is called with `pct: 100`
- **THEN** `level` is `"out"` and `words` begins with `"dry"`

### Requirement: Sidebar urgent window selection
When an agent has both a weekly and a short/5-hour quota window, the collapsed sidebar rail SHALL show the weekly window by default, switching to the short window only when the short window is `out` or `hot` with `danger >= week.danger`, or when `short.pct >= 80` and `short.pct > week.pct + 15`.

#### Scenario: Short window overrides weekly when hot and more urgent
- **WHEN** Claude's weekly window is `20%` (`ok`) and 5-hour window is `92%` (`hot`)
- **THEN** the Claude sidebar row displays the `5h` window

#### Scenario: Weekly window stays default when short window is moderate
- **WHEN** Claude's weekly window is `14%` (`ok`) and 5-hour window is `30%` (`ok`)
- **THEN** the Claude sidebar row displays the `7d` window

### Requirement: Sidebar rows and conditional Antigravity 3P visibility
`buildSidebarRows(limits, now)` SHALL build rows in order for Claude (`claude`), Codex (`codex`), Antigravity Gemini (`agy-gemini`, label `"AGY"`), and Antigravity 3P (`agy-3p`, label `"AGY 3P"`). Antigravity 3P SHALL be included in the sidebar only when its weekly or 5-hour used percentage is greater than `0`. Claude and Antigravity Gemini rows SHALL be marked `stale: true` when older than 6 hours (or when Antigravity reports `staleError`).

#### Scenario: Antigravity 3P hidden at 0% and shown when used
- **WHEN** `limits.antigravity.thirdParty` has `week.pct: 0` and `fiveHour.pct: 0`
- **THEN** `buildSidebarRows` returns `["claude", "codex", "agy-gemini"]`
- **WHEN** `limits.antigravity.thirdParty.week.pct` is `12`
- **THEN** `buildSidebarRows` returns `["claude", "codex", "agy-gemini", "agy-3p"]`

### Requirement: Dialog quota rulers
`buildDialogRulers(limits, now)` SHALL return separate cards for each available weekly and short/5-hour window across Claude, Codex (including `plan` in the subtitle when present), Antigravity Gemini, and Antigravity 3P. For Antigravity 3P, the weekly card SHALL appear whenever `thirdParty.week` is present and be marked `subdued: true` when neither 3P window has usage > 0%; the 3P 5-hour card SHALL appear only when 3P usage > 0%.

#### Scenario: Dialog shows subdued Antigravity 3P weekly card at 0%
- **WHEN** `limits.antigravity.thirdParty` has `week.pct: 0` and `fiveHour.pct: 0`
- **THEN** `buildDialogRulers` includes `agy-3p-week` with `subdued: true` and omits `agy-3p-5h`

### Requirement: Compact token and currency formatting
`fmtTokens` SHALL format token counts with `k`, `M`, `B`, `T` suffixes using one decimal place below 10 of a unit and whole numbers at or above 10. `fmtMoney(value, est)` SHALL prefix `"≈"` when `est` is true, format values under `$0.01` as `"<$0.01"`, values under `$10` to 2 decimal places, and values at or above `$10` as comma-grouped whole dollars.

#### Scenario: Formatting examples
- **WHEN** formatting `1_540_000` and `42_000` tokens
- **THEN** `fmtTokens` returns `"1.5M"` and `"42k"`
- **WHEN** formatting `$12.40` (estimated) and `$3.45` (direct)
- **THEN** `fmtMoney` returns `"≈$12"` and `"$3.45"`

### Requirement: Sidebar pools with both windows
`buildSidebarPools(limits, now)` SHALL return one pool per agent quota pool, in the same order, with the same ids, labels, Antigravity 3P visibility, and stale rules as the sidebar rows. Each pool SHALL carry both its short window (`short`) and weekly window (`week`), each evaluated with `evaluateLimit` or `null` when absent. Codex's short window SHALL use `short.windowMs`, defaulting to 5 hours.

#### Scenario: Pools carry both windows
- **WHEN** Claude has `fiveHour.pct: 30` and `week.pct: 14`
- **THEN** the `claude` pool has `short.pct` `30` and `week.pct` `14`

#### Scenario: Missing window is null
- **WHEN** Codex has a weekly window and `short: null`
- **THEN** the `codex` pool has `short: null` and an evaluated `week`

#### Scenario: Antigravity 3P hidden at 0%
- **WHEN** `limits.antigravity.thirdParty` has `week.pct: 0` and `fiveHour.pct: 0`
- **THEN** `buildSidebarPools` returns pools `["claude", "codex", "agy-gemini"]`

#### Scenario: Stale pools are marked
- **WHEN** `limits.claude.at` is more than 6 hours old, or Antigravity reports `staleError`
- **THEN** the corresponding pool has `stale: true`

### Requirement: Short reset label
`fmtResetShort(resets, now)` SHALL return `—` when `resets` is not a future time, a countdown via `fmtDuration` when the reset is less than 24 hours away, and otherwise the short weekday and `HH:MM` clock.

#### Scenario: Countdown and weekday forms
- **WHEN** a reset is 2 hours 27 minutes away
- **THEN** `fmtResetShort` returns `2h 27m`
- **WHEN** a reset is 3 days away
- **THEN** `fmtResetShort` returns the weekday and clock, for example `Sun 17:00`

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

### Requirement: Dashboard quota forecast
Dashboard quota charts SHALL anchor estimated hourly consumption to the provider reading. Short-window pace SHALL be linear. Weekly pace SHALL use a shared profile of active hours across providers from the previous 28 complete local days, weighted by recency and confidence, with smoothing and linear fallback for sparse history.

#### Scenario: Weekly prediction crosses the cap
- **WHEN** a reliable weekly projection reaches full usage before reset
- **THEN** the header, ring, hover time, and wait region share the same predicted exhaustion time

#### Scenario: Early or unavailable reading
- **WHEN** a window is too early, expired, or lacks a usable reset
- **THEN** no exhaustion forecast appears

#### Scenario: Partial hours and daylight saving
- **WHEN** a weekly window intersects partial hours or a daylight saving transition
- **THEN** each local slot contributes in proportion to its actual elapsed time

#### Scenario: Unused Antigravity third-party pool has a weekly reading
- **WHEN** neither third-party window has usage and the weekly reading is available
- **THEN** the dashboard shows the pool subdued and displays both available readings
