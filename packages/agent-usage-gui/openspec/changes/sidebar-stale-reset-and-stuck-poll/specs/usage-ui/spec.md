## MODIFIED Requirements

### Requirement: Sidebar widget data lifecycle and cross-view sync
On init (skipped during `herdr-app check`), the sidebar widget SHALL restore limits from shared state (`agent-usage-gui.limits`) or `~/.local/state/agent-usage-gui/snapshot.json`, then run `collect.mjs --limits`. It SHALL poll `--limits` every 60 seconds while active and visible, sync newer limits via shared state, and run `--limits --force` on refresh click without opening the dialog. Background polls SHALL run silently without showing the spinner; only manual refresh clicks SHALL display the spinner. A poll still in flight after 30 seconds SHALL be treated as lost: it SHALL NOT block later polls or keep the spinner shown, and its late result SHALL NOT overwrite a newer poll's state.

#### Scenario: Dialog collection refreshes the sidebar without waiting for the 60s poll
- **WHEN** the dialog completes a full collection and publishes newer limits to `agent-usage-gui.limits`
- **THEN** the sidebar widget updates its rows from shared state on its next render

#### Scenario: Background poll does not show the refresh spinner
- **WHEN** an init or 60-second background `--limits` poll is in flight and the sidebar re-renders
- **THEN** the refresh button continues to show the static refresh icon rather than the spinner

#### Scenario: Manual refresh does not open the dialog
- **WHEN** the user clicks the refresh button in the sidebar widget
- **THEN** click propagation is stopped, the refresh button displays the spinner until the forced `--limits --force` poll finishes, and the dialog does not open

#### Scenario: Lost poll does not pin the spinner
- **WHEN** a poll's task is dropped before it finishes and more than 30 seconds pass
- **THEN** the next background poll or manual refresh runs normally, and the refresh button stops showing the spinner

### Requirement: Sidebar window details
Each window in the expanded sidebar SHALL show its tag, rounded percentage coloured by pace level, a reset label, and a track with used fill and even-pace tick. Hovering a window SHALL show a tooltip with used %, even pace, projected % at reset when known, and reset time.

#### Scenario: Reset label format
- **WHEN** a window resets in under 24 hours
- **THEN** its reset label is a countdown such as `2h 27m` or `34m`
- **WHEN** a window resets in 24 hours or more
- **THEN** its reset label is the weekday and clock, such as `Wed 17:00`

#### Scenario: Missing window
- **WHEN** a pool has no 5h window, or the window has no numeric percentage
- **THEN** that half shows `—` for the percentage, an empty track, and `—` for the reset label
- **WHEN** a window has a percentage and no reset time
- **THEN** that half shows its percentage and fill, no pace tick, and `—` for the reset label

#### Scenario: Hovering a window shows its details
- **WHEN** the user hovers over Claude's 7d half
- **THEN** a tooltip shows the used percentage, even-pace percentage, projected percentage at reset when known, and the reset time

#### Scenario: Window whose reset time has passed
- **WHEN** a window's reading has a reset time that has already passed (for example, Claude's statusline cache before the new 5h window is reported)
- **THEN** that half shows `reset` for the reset label, renders its percentage, fill and tick in the dim text colour with no pace tick, and its tooltip says the percentage is the last reading and the new window has not been reported yet
