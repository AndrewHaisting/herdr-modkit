## ADDED Requirements

### Requirement: Usage time slots
`buildUsage(data, rangeId, breakdown)` SHALL bucket usage for `day` (24 hourly slots ending with the current hour, `unit: "hour"`), `week` (7 daily slots ending today), `month` (30 daily slots ending today), and `all` (daily slots up to 65 days, or Monday-aligned weekly slots beyond that). It SHALL return per-slot token and cost totals, and the overall total SHALL equal the sum of its slots.

#### Scenario: 24h range produces 24 hourly slots
- **WHEN** `buildUsage(data, "day", "model")` is called
- **THEN** `unit` is `"hour"` and `starts.length` is `24`

#### Scenario: All-time range switches to weekly slots past 65 days
- **WHEN** `data.firstDay` is 90 days before today and the range is `all`
- **THEN** `unit` is `"week"` and slots are Monday-aligned

### Requirement: Usage breakdown groups
`buildUsage` SHALL group usage by `model`, `project` or `agent`, and the groups' slot values SHALL add up to the slot totals. Model groups SHALL be companies (Anthropic, OpenAI, Google, Other), chosen by model ID and then by agent, each with at most four model rows. Projects SHALL show the top five in the range and fold the rest into one row. A model, or a project among the eight largest of all time, SHALL keep its color across ranges. Cost SHALL be `null` when none of a group's usage has a known price.

#### Scenario: A model run by another agent
- **WHEN** OpenCode runs `claude-opus-5-6`
- **THEN** its usage counts under Anthropic

#### Scenario: Unpriced usage
- **WHEN** a model's rows all have `cost: null`
- **THEN** its cost is `null` and other costs still add up

### Requirement: Rolling average
`buildUsage` SHALL return a trailing average per slot over 3 hours, 7 days or 4 weeks, matching the slot unit. It SHALL include usage from before the range, and SHALL be `null` before the first recorded day rather than counting unrecorded time as zero.

#### Scenario: Average at the start of a range
- **WHEN** usage exists on the day before a 7-day range begins
- **THEN** the first slot's average includes that day

## MODIFIED Requirements

### Requirement: 26-week activity heatmap
`buildHeatmap(data)` SHALL construct a 26-column Monday-aligned grid ending today across all agents and projects. Future days SHALL be marked `future: true` with `level: -1`. Non-zero days SHALL be assigned rank-based intensity levels `1` through `4` (a single active day gets `4`), and the output SHALL include `activeDays`, longest consecutive `streak`, `busiest` day, and `months` labels.

#### Scenario: Multi-day activity computes active days and streak
- **WHEN** a dataset has usage on two consecutive days within the last 26 weeks
- **THEN** `buildHeatmap` returns `weeks: 26`, `activeDays: 2`, `streak: 2`, and non-zero cells with intensity levels in `1..4`

## REMOVED Requirements

### Requirement: Time-range bucketing
**Reason**: `buildUsage` replaces `buildRangeView`, and the filters are gone.

### Requirement: Cross-filtering for totals, models, and sessions
**Reason**: `buildUsage` replaces `buildRangeView`, and the filters are gone.

### Requirement: Filter-preserving agent and project lists
**Reason**: `buildUsage` replaces `buildRangeView`, and the filters are gone.
