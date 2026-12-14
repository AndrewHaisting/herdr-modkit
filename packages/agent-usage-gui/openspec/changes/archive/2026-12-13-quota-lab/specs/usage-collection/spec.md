## ADDED Requirements

### Requirement: Background quota history
Fast polls and full scans SHALL retain changed quota readings from the last 28 days in `quota-history.json` under the state lock. Each record SHALL contain only pool, window, plan, duration, percentage, sample time and reset time. A busy lock MAY skip the history update.

#### Scenario: The prototype is closed
- **WHEN** an existing sidebar poll receives a changed valid reading
- **THEN** the collector records the change without scanning transcripts or replacing the full snapshot

#### Scenario: Readings repeat
- **WHEN** simultaneous sessions repeat or lag a percentage for the same plan and window with reset times within one minute
- **THEN** the first observation is retained without duplicate samples

#### Scenario: State is disabled
- **WHEN** the collector runs with `--no-state`
- **THEN** it neither reads nor writes quota history
