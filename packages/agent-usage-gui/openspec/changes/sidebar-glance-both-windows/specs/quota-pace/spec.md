## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Sidebar urgent window selection
When an agent has both a weekly and a short/5-hour quota window, the collapsed sidebar rail SHALL show the weekly window by default, switching to the short window only when the short window is `out` or `hot` with `danger >= week.danger`, or when `short.pct >= 80` and `short.pct > week.pct + 15`.

#### Scenario: Short window overrides weekly when hot and more urgent
- **WHEN** Claude's weekly window is `20%` (`ok`) and 5-hour window is `92%` (`hot`)
- **THEN** the Claude sidebar row displays the `5h` window

#### Scenario: Weekly window stays default when short window is moderate
- **WHEN** Claude's weekly window is `14%` (`ok`) and 5-hour window is `30%` (`ok`)
- **THEN** the Claude sidebar row displays the `7d` window
