## MODIFIED Requirements

### Requirement: Row bucketing and session summary output
In full mode, the collector SHALL aggregate events into chronologically sorted `rows` keyed by `(local date, hour start or null, agent, project, model, sub)`, keeping local hour `h` for the today and the previous 28 complete local days and `h: null` for older dates. It SHALL also emit `sessionCount` and `sessions` with up to the 50 largest sessions by total tokens, including each session's dominant model and subagent token fraction.

#### Scenario: Recent events retain hourly granularity while older events collapse to daily
- **WHEN** events occur today and 29 days ago for the same agent, project, and model
- **THEN** today's row has a numeric hour `h` and the 29-day-old row has `h: null`

#### Scenario: Local hour repeats at a daylight-saving transition
- **WHEN** two distinct elapsed hours share a local hour label
- **THEN** their hourly rows carry distinct timestamps

## ADDED Requirements

### Requirement: Observed exhaustion persistence
Full snapshots SHALL retain the earliest observed full reading for each active quota window across refreshes and restarts. A different reset identifies a new window. The timestamp represents an observation.

#### Scenario: A full reading repeats
- **WHEN** a subsequent collection reports the same full quota window
- **THEN** the snapshot retains the first full observation
