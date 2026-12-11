# Spec Delta

## MODIFIED Requirements

### Requirement: Full usage dialog lifecycle and commands
On init (skipped during `herdr-app check`), the dialog SHALL restore `~/.local/state/agent-usage-gui/snapshot.json` if valid (`v: 1`), run a full `collect.mjs` scan, apply its output, and auto-refresh every 3 minutes while active and visible. The dialog SHALL NOT write `snapshot.json`; the collector persists it. It SHALL also handle mod commands `"refresh"` and range IDs (`"day"`, `"week"`, `"month"`, `"all"`).

#### Scenario: Snapshot renders immediately while fresh collection runs
- **WHEN** the dialog opens and a valid `v: 1` `snapshot.json` exists
- **THEN** the dialog displays the cached usage immediately and refreshes in place once `collect.mjs` finishes

#### Scenario: Dialog does not write the snapshot
- **WHEN** the dialog finishes a full collection
- **THEN** it renders the collector's stdout and leaves `snapshot.json` to the collector, without writing that file itself

### Requirement: Full usage dialog keyboard navigation
Without modifier keys, the dialog SHALL map `1`–`4` to `24h`, `7d`, `30d`, and `All` ranges, `r` to a forced collection (`--force`), and `Escape` to clear `projectFilter` first, then `agentFilter`, and close the overlay when neither filter is active.

#### Scenario: Layered Escape dismissal
- **WHEN** both a project filter and an agent filter are active and the user presses `Escape` three times
- **THEN** the first press clears the project filter, the second clears the agent filter, and the third closes the dialog overlay

#### Scenario: Pressing R forces a fresh collection
- **WHEN** the dialog has focus and the user presses `r`
- **THEN** the dialog runs `collect.mjs --force` (bypassing the Antigravity quota TTL), and the collector updates the snapshot
