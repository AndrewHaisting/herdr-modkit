# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Sidebar urgent window selection`
- TO: `### Requirement: Glance urgent window selection`

- FROM: `### Requirement: Sidebar rows and conditional Antigravity 3P visibility`
- TO: `### Requirement: Glance rows and conditional Antigravity 3P visibility`

- FROM: `### Requirement: Dialog quota rulers`
- TO: `### Requirement: Quotas rulers`

- FROM: `### Requirement: Sidebar pools with both windows`
- TO: `### Requirement: Glance pools with both windows`

## ADDED Requirements

### Requirement: Glance status label
`glanceStatus(limitsAt, now, refreshing)` SHALL return `"Refreshing…"` when `refreshing` is true, `""` when `limitsAt` is not a positive finite number, and `fmtAgo(limitsAt, now)` otherwise.

#### Scenario: Status reflects refreshing and loaded states
- **WHEN** `glanceStatus` is called with `refreshing: true`
- **THEN** it returns `"Refreshing…"`
- **WHEN** `glanceStatus` is called with `refreshing: false` and `limitsAt` 5 minutes before `now`
- **THEN** it returns `"5m ago"`
- **WHEN** `glanceStatus` is called with `refreshing: false` and `limitsAt: 0`
- **THEN** it returns `""`

## MODIFIED Requirements

### Requirement: Glance urgent window selection
When an agent has both a weekly and a short/5-hour quota window, the Glance `rail` layout SHALL show the weekly window by default, switching to the short window only when the short window is `out` or `hot` with `danger >= week.danger`, or when `short.pct >= 80` and `short.pct > week.pct + 15`.

#### Scenario: Short window overrides weekly when hot and more urgent
- **WHEN** Claude's weekly window is `20%` (`ok`) and 5-hour window is `92%` (`hot`)
- **THEN** the Claude Glance row displays the `5h` window

#### Scenario: Weekly window stays default when short window is moderate
- **WHEN** Claude's weekly window is `14%` (`ok`) and 5-hour window is `30%` (`ok`)
- **THEN** the Claude Glance row displays the `7d` window

### Requirement: Glance rows and conditional Antigravity 3P visibility
`buildGlanceRows(limits, now)` SHALL build rows in order for Claude (`claude`), Codex (`codex`), Antigravity Gemini (`agy-gemini`, label `"AGY"`), and Antigravity 3P (`agy-3p`, label `"AGY 3P"`). Antigravity 3P SHALL be included in Glance only when its weekly or 5-hour used percentage is greater than `0`. Claude and Antigravity Gemini rows SHALL be marked `stale: true` when older than 6 hours (or when Antigravity reports `staleError`).

#### Scenario: Antigravity 3P hidden at 0% and shown when used
- **WHEN** `limits.antigravity.thirdParty` has `week.pct: 0` and `fiveHour.pct: 0`
- **THEN** `buildGlanceRows` returns `["claude", "codex", "agy-gemini"]`
- **WHEN** `limits.antigravity.thirdParty.week.pct` is `12`
- **THEN** `buildGlanceRows` returns `["claude", "codex", "agy-gemini", "agy-3p"]`

### Requirement: Quotas rulers
`buildQuotaRulers(limits, now)` SHALL return separate cards for each available weekly and short/5-hour window across Claude, Codex (including `plan` in the subtitle when present), Antigravity Gemini, and Antigravity 3P. For Antigravity 3P, the weekly card SHALL appear whenever `thirdParty.week` is present and be marked `subdued: true` when neither 3P window has usage > 0%; the 3P 5-hour card SHALL appear only when 3P usage > 0%.

#### Scenario: Dialog shows subdued Antigravity 3P weekly card at 0%
- **WHEN** `limits.antigravity.thirdParty` has `week.pct: 0` and `fiveHour.pct: 0`
- **THEN** `buildQuotaRulers` includes `agy-3p-week` with `subdued: true` and omits `agy-3p-5h`

### Requirement: Glance pools with both windows
`buildGlancePools(limits, now)` SHALL return one pool per agent quota pool, in the same order, with the same ids, labels, Antigravity 3P visibility, and stale rules as `buildGlanceRows`. Each pool SHALL carry both its short window (`short`) and weekly window (`week`), each evaluated with `evaluateLimit` or `null` when absent. Codex's short window SHALL use `short.windowMs`, defaulting to 5 hours.

#### Scenario: Pools carry both windows
- **WHEN** Claude has `fiveHour.pct: 30` and `week.pct: 14`
- **THEN** the `claude` pool has `short.pct` `30` and `week.pct` `14`

#### Scenario: Missing window is null
- **WHEN** Codex has a weekly window and `short: null`
- **THEN** the `codex` pool has `short: null` and an evaluated `week`

#### Scenario: Antigravity 3P hidden at 0%
- **WHEN** `limits.antigravity.thirdParty` has `week.pct: 0` and `fiveHour.pct: 0`
- **THEN** `buildGlancePools` returns pools `["claude", "codex", "agy-gemini"]`

#### Scenario: Stale pools are marked
- **WHEN** `limits.claude.at` is more than 6 hours old, or Antigravity reports `staleError`
- **THEN** the corresponding pool has `stale: true`
