## REMOVED Requirements

### Requirement: Sidebar expanded layout
**Reason**: The single-window rows and the footer forecast with hover preview are replaced by a per-pool layout that shows both the 5h and 7d windows with their reset times.
**Migration**: See "Sidebar expanded pool layout", "Sidebar window details", and "Sidebar expanded controls". Forecast detail is in each window's tooltip instead of the footer.

## ADDED Requirements

### Requirement: Sidebar expanded pool layout
When the sidebar layout width is at least `160px`, the sidebar widget SHALL render, for each sidebar pool, a name line (agent icon and label) above a row holding the pool's 5h window on the left and its 7d window on the right, in equal halves.

#### Scenario: Both windows are visible for every agent
- **WHEN** limits contain Claude (5h `25%`, 7d `40%`) and Codex (short `10%`, 7d `55%`)
- **THEN** the expanded sidebar shows a Claude name line with `5h 25%` and `7d 40%` beneath it, and a Codex name line with `5h 10%` and `7d 55%` beneath it

#### Scenario: Stale pool is dimmed
- **WHEN** a pool is stale
- **THEN** its label, percentages, fills, and pace ticks render in the dim text colour instead of pace colours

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
- **WHEN** a window has a percentage but no future reset time
- **THEN** that half shows its percentage and fill, no pace tick, and `—` for the reset label

#### Scenario: Hovering a window shows its details
- **WHEN** the user hovers over Claude's 7d half
- **THEN** a tooltip shows the used percentage, even-pace percentage, projected percentage at reset when known, and the reset time

### Requirement: Sidebar expanded controls
The first pool's name line SHALL end with a pulsing count of `working` agents when > 0 and the refresh button. With no pools, the widget SHALL show the loading or error text with the refresh button. Clicking elsewhere on the widget SHALL open the full dialog.

#### Scenario: Refresh button stays reachable
- **WHEN** the expanded sidebar shows at least one pool
- **THEN** the refresh button appears at the right end of the first pool's name line, and clicking it runs a forced refresh without opening the dialog

#### Scenario: Clicking the widget opens the dialog
- **WHEN** the user clicks the expanded sidebar outside the refresh button
- **THEN** the full usage dialog opens
