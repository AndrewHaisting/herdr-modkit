## MODIFIED Requirements

### Requirement: Sidebar widget data lifecycle and cross-view sync
On init (skipped during `herdr-app check`), the sidebar widget SHALL restore limits from shared state (`agent-usage-gui.limits`) or `~/.local/state/agent-usage-gui/snapshot.json`, then run `collect.mjs --limits`. It SHALL poll `--limits` every 60 seconds while active and visible, sync newer limits via shared state, and run `--limits --force` on refresh click without opening the dialog. Background polls SHALL notify the view on start and surface a subtle refreshing state without showing the spinner; only manual refresh clicks SHALL display the spinner. A poll still in flight after 30 seconds SHALL be treated as lost and SHALL NOT block later polls or pin the refreshing state or spinner.

#### Scenario: Dialog collection refreshes the sidebar without waiting for the 60s poll
- **WHEN** the dialog completes a full collection and publishes newer limits to `agent-usage-gui.limits`
- **THEN** the sidebar widget updates its rows from shared state on its next render

#### Scenario: Background poll does not show the refresh spinner
- **WHEN** an init or 60-second background `--limits` poll is in flight
- **THEN** the sidebar re-renders with the refreshing state (inline `"Refreshing…"` text in expanded mode, pulsing opacity on the refresh icon in rail mode, and `"Refreshing usage…"` tooltip in both), while the refresh button continues to show the static refresh icon rather than the spinner

#### Scenario: Manual refresh does not open the dialog
- **WHEN** the user clicks the refresh button in the sidebar widget
- **THEN** click propagation is stopped, the refresh button displays the spinner (and `"Refreshing…"` in expanded mode) until the forced `--limits --force` poll finishes, and the dialog does not open

#### Scenario: Lost poll does not pin the spinner
- **WHEN** a poll's task is dropped before it finishes and more than 30 seconds pass
- **THEN** the next background poll or manual refresh runs normally, and the widget clears both the refreshing state and the spinner

### Requirement: Sidebar collapsed rail layout
When the sidebar layout width is narrower than `160px`, the sidebar widget SHALL render a compact vertical rail showing up to 3 agent rows (icon, rounded percentage, and thin track) above the refresh button, with `8px` bottom padding. During a background poll, the rail refresh button SHALL gently pulse the static refresh icon's opacity and show `"Refreshing usage…"` in its tooltip; when idle, its tooltip SHALL include the relative last-updated time when loaded. Clicking elsewhere on the rail SHALL open the full dialog.

#### Scenario: Collapsed sidebar switches to rail mode
- **WHEN** the sidebar column width is narrower than `160px`
- **THEN** the widget renders the vertical rail layout instead of expanded rows

#### Scenario: Rail refresh button reflects background poll
- **WHEN** a background `--limits` poll is in flight in rail mode
- **THEN** the refresh button shows the static refresh icon with pulsing opacity and its tooltip reads `Refreshing usage…`

#### Scenario: Rail refresh button tooltip shows last-updated time
- **WHEN** no poll is in flight, limits were updated 2 minutes ago, and the user hovers the refresh button in rail mode
- **THEN** the tooltip displays the relative last-updated time (e.g., `Refresh usage limits · updated 2m ago`)

## REMOVED Requirements

### Requirement: Sidebar expanded controls
**Reason**: Replaced by `Sidebar expanded status and controls`, which always shows the relative last-updated timestamp once limits are loaded (removing the 5-minute hiding threshold) and shows `"Refreshing…"` during in-flight polls.
**Migration**: Use `Sidebar expanded status and controls`.

## ADDED Requirements

### Requirement: Sidebar expanded status and controls
The first pool's name line SHALL end with the refresh button and SHALL NOT display a working-agent dot or count. Before the refresh button, it SHALL display `"Refreshing…"` in dim text while any poll is in flight, and otherwise SHALL always display the `fmtAgo` relative last-updated timestamp in dim text once limits have been loaded. The refresh button tooltip SHALL display `"Refreshing usage…"` while a poll is in flight and otherwise include the relative last-updated time when known. With no pools, the widget SHALL show the loading or error text with the refresh button. Clicking elsewhere on the widget SHALL open the full dialog.

#### Scenario: Fresh limits show relative timestamp
- **WHEN** no poll is in flight, the expanded sidebar shows at least one pool, and limits were last updated 30 seconds ago
- **THEN** the right end of the first pool's name line shows `just now` in dim text beside the refresh button, and no pulsing working-agent dot or count is rendered

#### Scenario: Older limits show relative timestamp
- **WHEN** no poll is in flight, the expanded sidebar shows at least one pool, and limits were last updated 7 minutes ago
- **THEN** the right end of the first pool's name line shows `7m ago` in dim text beside the refresh button

#### Scenario: No timestamp before limits load
- **WHEN** no poll is in flight and limits have not been loaded yet
- **THEN** the first pool's name line shows no timestamp

#### Scenario: In-flight poll replaces timestamp with Refreshing text
- **WHEN** a background or manual `--limits` poll is in flight and the expanded sidebar shows at least one pool
- **THEN** the status slot beside the refresh button shows `Refreshing…` in dim text, and the refresh button tooltip reads `Refreshing usage…`

#### Scenario: Tooltip still shows the last-updated time when fresh
- **WHEN** no poll is in flight, limits were last updated 30 seconds ago, and the user hovers the refresh button in the expanded sidebar
- **THEN** the tooltip reads `Refresh usage limits · updated just now`

#### Scenario: Refresh button stays reachable
- **WHEN** the expanded sidebar shows at least one pool
- **THEN** the refresh button appears at the right end of the first pool's name line, and clicking it runs a forced refresh without opening the dialog

#### Scenario: Clicking the widget opens the dialog
- **WHEN** the user clicks the expanded sidebar outside the refresh button
- **THEN** the full usage dialog opens
