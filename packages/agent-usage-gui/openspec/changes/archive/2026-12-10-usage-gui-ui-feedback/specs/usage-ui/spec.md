## MODIFIED Requirements

### Requirement: Sidebar widget data lifecycle and cross-view sync
On init (skipped during `herdr-app check`), the sidebar widget SHALL restore limits from shared state (`agent-usage-gui.limits`) or `~/.local/state/agent-usage-gui/snapshot.json`, then run `collect.mjs --limits`. It SHALL poll `--limits` every 60 seconds while active and visible, sync newer limits via shared state, and run `--limits --force` on refresh click without opening the dialog. Background polls SHALL run silently without showing the spinner; only manual refresh clicks SHALL display the spinner.

#### Scenario: Dialog collection refreshes the sidebar without waiting for the 60s poll
- **WHEN** the dialog completes a full collection and publishes newer limits to `agent-usage-gui.limits`
- **THEN** the sidebar widget updates its rows from shared state on its next render

#### Scenario: Background poll does not show the refresh spinner
- **WHEN** an init or 60-second background `--limits` poll is in flight and the sidebar re-renders
- **THEN** the refresh button continues to show the static refresh icon rather than the spinner

#### Scenario: Manual refresh does not open the dialog
- **WHEN** the user clicks the refresh button in the sidebar widget
- **THEN** click propagation is stopped, the refresh button displays the spinner until the forced `--limits --force` poll finishes, and the dialog does not open

### Requirement: Sidebar collapsed rail layout
When the sidebar layout width is narrower than `160px`, the sidebar widget SHALL render a compact vertical rail showing up to 3 agent rows (icon, rounded percentage, and thin track) above the refresh button, with bottom padding (`8px`) beneath the rail content. The refresh button tooltip SHALL include the relative last-updated time when limits have been loaded. Clicking elsewhere on the rail SHALL open the full dialog.

#### Scenario: Collapsed sidebar switches to rail mode
- **WHEN** the sidebar column width is narrower than `160px`
- **THEN** the widget renders the vertical rail layout instead of expanded rows

#### Scenario: Rail refresh button tooltip shows last-updated time
- **WHEN** limits were updated 2 minutes ago and the user hovers the refresh button in rail mode
- **THEN** the tooltip displays the relative last-updated time (e.g., `Refresh usage limits · updated 2m ago`)

### Requirement: Sidebar expanded pool layout
When the sidebar layout width is at least `160px`, the sidebar widget SHALL render, for each sidebar pool, a name line (agent icon and label) above a row holding the pool's 5h window on the left and its 7d window on the right, in equal halves. The expanded container SHALL include extra bottom padding (`14px` on the outer wrapper plus `2px` on the list, vs `6px` top wrapper padding) so the bottom quota bar has clear breathing room above the lower edge of the sidebar block.

#### Scenario: Both windows are visible for every agent
- **WHEN** limits contain Claude (5h `25%`, 7d `40%`) and Codex (short `10%`, 7d `55%`)
- **THEN** the expanded sidebar shows a Claude name line with `5h 25%` and `7d 40%` beneath it, and a Codex name line with `5h 10%` and `7d 55%` beneath it

#### Scenario: Stale pool is dimmed
- **WHEN** a pool is stale
- **THEN** its label, percentages, fills, and pace ticks render in the dim text colour instead of pace colours

### Requirement: Sidebar expanded controls
The first pool's name line SHALL end with a subtle relative last-updated timestamp (formatted via `fmtAgo`, omitted before limits are loaded) and the refresh button; it SHALL NOT display a working-agent dot or count. The refresh button tooltip SHALL include the relative last-updated time when known. With no pools, the widget SHALL show the loading or error text with the refresh button. Clicking elsewhere on the widget SHALL open the full dialog.

#### Scenario: First pool line shows last-updated time and refresh button without working-agent indicator
- **WHEN** the expanded sidebar shows at least one pool and limits were last updated 1 minute ago
- **THEN** the right end of the first pool's name line shows `1m ago` in dim text beside the refresh button, and no pulsing working-agent dot or count is rendered

#### Scenario: Refresh button stays reachable
- **WHEN** the expanded sidebar shows at least one pool
- **THEN** the refresh button appears at the right end of the first pool's name line, and clicking it runs a forced refresh without opening the dialog

#### Scenario: Clicking the widget opens the dialog
- **WHEN** the user clicks the expanded sidebar outside the refresh button
- **THEN** the full usage dialog opens
