# usage-aggregation Specification

## Purpose

Prepares collected usage documents and aggregates them into time ranges, stacked agent series, project and model breakdowns, top sessions, and a 26-week activity heatmap.

## ADDED Requirements

### Requirement: Project grouping and name disambiguation
`prepareDoc(doc)` SHALL group empty paths, `/`, temporary prefixes (`/tmp/`, `/private/tmp/`, `/private/var/`, `/var/folders/`), and shallow home paths (`<= 2` path segments) under `"Other folders"` (`__other__`). For all other paths it SHALL use the folder basename as the project name, and when distinct projects share the same basename, set each project's `sub` to its parent folder name.

#### Scenario: Duplicate folder basenames are disambiguated by parent
- **WHEN** usage rows come from `/Users/me/work/api` and `/Users/me/personal/api`
- **THEN** both projects have `name: "api"` with `sub: "work"` and `sub: "personal"` respectively

#### Scenario: Home and temp directories collapse into Other folders
- **WHEN** usage rows come from `/Users/me` and `/tmp/scratch`
- **THEN** both map to the `"Other folders"` project key `__other__`

### Requirement: Time-range bucketing
`buildRangeView(data, rangeId, filters)` SHALL bucket activity for `day` (24 rolling hourly slots, `unit: "hour"`), `week` (7 daily slots ending today), `month` (30 daily slots ending today), and `all` (daily slots up to 65 days, or Monday-aligned weekly slots when the span exceeds 65 days). Each bar SHALL store per-agent token totals in `[claude, codex, antigravity]` order plus combined `total`, `cost`, and `n`.

#### Scenario: 24h range produces 24 hourly bars
- **WHEN** `buildRangeView(data, "day")` is called
- **THEN** `unit` is `"hour"` and `bars.length` is `24`

#### Scenario: All-time range switches to weekly buckets past 65 days
- **WHEN** `data.firstDay` is 90 days before today and `buildRangeView(data, "all")` is called
- **THEN** `unit` is `"week"` and buckets are Monday-aligned

### Requirement: Cross-filtering for totals, models, and sessions
In `buildRangeView`, summary totals (`T`, `tok`, `cost`, `n`, `subShare`), stacked `bars`, `modelsByAgent`, and `sessions` (up to 8 sorted by `tok` descending) SHALL reflect both active `agent` and `project` filters. The range view's `est` flag SHALL be `true` when estimated cost is at least 5% of total non-zero cost.

#### Scenario: Filtering by Antigravity isolates totals and models
- **WHEN** `buildRangeView(data, "week", { agent: "antigravity" })` is called on multi-agent data
- **THEN** `T` and `modelsByAgent` include only Antigravity usage

### Requirement: Filter-preserving agent and project lists
In `buildRangeView`, `agentsSummary` SHALL respect the `project` filter while ignoring the `agent` filter so agent pills remain switchable with accurate shares. Conversely, `projects` (sorted by `T` descending with per-agent `byAgent` splits) SHALL respect the `agent` filter while ignoring the `project` filter so projects remain switchable.

#### Scenario: Agent shares remain populated while one agent is selected
- **WHEN** `buildRangeView(data, "week", { agent: "antigravity" })` is called on data containing Claude, Codex, and Antigravity rows
- **THEN** `agentsSummary` still includes non-zero shares for all three agents

### Requirement: Human-readable model name formatting
`formatModelName(id)` SHALL format Claude IDs (e.g., `claude-opus-5-5` → `"Opus 5.5"`), GPT IDs (e.g., `gpt-5.4-mini` → `"GPT-5.4 Mini"`), Gemini IDs with optional effort suffix (e.g., `gemini-4-neon-high` → `"Gemini 4 Neon (High)"`), return `"Unknown"` for empty or `"unknown"`, and title-case hyphen-separated segments for other IDs.

#### Scenario: Model ID formatting across all three agents
- **WHEN** formatting `"claude-opus-5-5"`, `"gpt-5.4-mini"`, and `"gemini-4-neon-high"`
- **THEN** `formatModelName` returns `"Opus 5.5"`, `"GPT-5.4 Mini"`, and `"Gemini 4 Neon (High)"`

### Requirement: 26-week activity heatmap
`buildHeatmap(data, filters)` SHALL construct a 26-column Monday-aligned grid ending today, filtered by `agent` and `project` when set. Future days SHALL be marked `future: true` with `level: -1`. Non-zero days SHALL be assigned rank-based intensity levels `1` through `4` (a single active day gets `4`), and the output SHALL include `activeDays`, longest consecutive `streak`, `busiest` day, and `months` labels.

#### Scenario: Multi-day activity computes active days and streak
- **WHEN** a dataset has usage on two consecutive days within the last 26 weeks
- **THEN** `buildHeatmap` returns `weeks: 26`, `activeDays: 2`, `streak: 2`, and non-zero cells with intensity levels in `1..4`
