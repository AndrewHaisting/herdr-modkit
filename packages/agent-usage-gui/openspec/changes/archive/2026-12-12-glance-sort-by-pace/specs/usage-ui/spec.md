# Spec Delta

## ADDED Requirements

### Requirement: Animated glance reordering
When the glance order changes, each pool (expanded) or row (rail) SHALL slide smoothly from its old slot to its new one using a native eased transition of about `350ms`. Rows SHALL NOT jump or flash. Rows whose slot did not change SHALL stay still. The animation SHALL run natively and SHALL NOT rely on redraw timers.

#### Scenario: Two agents swap places
- **WHEN** a poll makes Codex overtake Claude in the expanded glance
- **THEN** Codex's pool slides up into the top slot while Claude's slides down into Codex's old slot, both over about `350ms` with ease-in-out easing

#### Scenario: Rail reorders smoothly
- **WHEN** the rail order changes
- **THEN** the rail rows slide to their new slots instead of jumping

## MODIFIED Requirements

### Requirement: Sidebar collapsed rail layout
When the sidebar layout width is narrower than `160px`, the sidebar widget SHALL render a compact vertical rail above the refresh button, with `8px` bottom padding. The rail SHALL show the first 3 agent rows in glance headroom order, each with an icon, a rounded percentage, and a thin track. During a background poll, the rail refresh button SHALL gently pulse the static refresh icon's opacity and show `"Refreshing usage…"` in its tooltip; when idle, its tooltip SHALL include the relative last-updated time when loaded. Clicking elsewhere on the rail SHALL open the full dialog.

#### Scenario: Collapsed sidebar switches to rail mode
- **WHEN** the sidebar column width is narrower than `160px`
- **THEN** the widget renders the vertical rail layout instead of expanded rows

#### Scenario: Rail follows headroom order
- **WHEN** Codex has the most pace headroom
- **THEN** Codex's row is the top row of the rail

#### Scenario: Rail refresh button reflects background poll
- **WHEN** a background `--limits` poll is in flight in rail mode
- **THEN** the refresh button shows the static refresh icon with pulsing opacity and its tooltip reads `Refreshing usage…`

#### Scenario: Rail refresh button tooltip shows last-updated time
- **WHEN** no poll is in flight, limits were updated 2 minutes ago, and the user hovers the refresh button in rail mode
- **THEN** the tooltip displays the relative last-updated time (e.g., `Refresh usage limits · updated 2m ago`)

### Requirement: Sidebar expanded pool layout
When the sidebar layout width is at least `160px`, the sidebar widget SHALL render each sidebar pool in glance headroom order. Each pool SHALL have a name line (agent icon and label) above a row holding the pool's 5h window on the left and its 7d window on the right, in equal halves. The expanded container SHALL include extra bottom padding (`14px` on the outer wrapper plus `2px` on the list, vs `6px` top wrapper padding) so the bottom quota bar has clear breathing room above the lower edge of the sidebar block.

#### Scenario: Both windows are visible for every agent
- **WHEN** limits contain Claude (5h `25%`, 7d `40%`) and Codex (short `10%`, 7d `55%`)
- **THEN** the expanded sidebar shows a Claude name line with `5h 25%` and `7d 40%` beneath it, and a Codex name line with `5h 10%` and `7d 55%` beneath it

#### Scenario: Most headroom on top
- **WHEN** Codex has more pace headroom than Claude by more than the hysteresis margin
- **THEN** Codex's pool is rendered above Claude's

#### Scenario: Stale pool is dimmed
- **WHEN** a pool is stale
- **THEN** its label, percentages, fills, and pace ticks render in the dim text colour instead of pace colours

### Requirement: Sidebar expanded status and controls
The top name line of the expanded glance SHALL end with the refresh button and SHALL NOT display a working-agent dot or count. The controls SHALL stay in that position whichever pool is first and SHALL NOT move when pools reorder. Before the refresh button, it SHALL display `"Refreshing…"` in dim text while any poll is in flight, and otherwise SHALL always display the `fmtAgo` relative last-updated timestamp in dim text once limits have been loaded. The refresh button tooltip SHALL display `"Refreshing usage…"` while a poll is in flight and otherwise include the relative last-updated time when known. With no pools, the widget SHALL show the loading or error text with the refresh button. Clicking elsewhere on the widget SHALL open the full dialog.

#### Scenario: Fresh limits show relative timestamp
- **WHEN** no poll is in flight, the expanded sidebar shows at least one pool, and limits were last updated 30 seconds ago
- **THEN** the right end of the top name line shows `just now` in dim text beside the refresh button, and no pulsing working-agent dot or count is rendered

#### Scenario: Older limits show relative timestamp
- **WHEN** no poll is in flight, the expanded sidebar shows at least one pool, and limits were last updated 7 minutes ago
- **THEN** the right end of the top name line shows `7m ago` in dim text beside the refresh button

#### Scenario: No timestamp before limits load
- **WHEN** no poll is in flight and limits have not been loaded yet
- **THEN** the top name line shows no timestamp

#### Scenario: In-flight poll replaces timestamp with Refreshing text
- **WHEN** a background or manual `--limits` poll is in flight and the expanded sidebar shows at least one pool
- **THEN** the status slot beside the refresh button shows `Refreshing…` in dim text, and the refresh button tooltip reads `Refreshing usage…`

#### Scenario: Tooltip still shows the last-updated time when fresh
- **WHEN** no poll is in flight, limits were last updated 30 seconds ago, and the user hovers the refresh button in the expanded sidebar
- **THEN** the tooltip reads `Refresh usage limits · updated just now`

#### Scenario: Refresh button stays reachable
- **WHEN** the expanded sidebar shows at least one pool
- **THEN** the refresh button appears at the right end of the top name line, and clicking it runs a forced refresh without opening the dialog

#### Scenario: Controls stay put during a reorder
- **WHEN** pools swap places in the expanded glance
- **THEN** the status label and refresh button remain on the top line without moving, while the pools slide beneath them

#### Scenario: Clicking the widget opens the dialog
- **WHEN** the user clicks the expanded sidebar outside the refresh button
- **THEN** the full usage dialog opens
