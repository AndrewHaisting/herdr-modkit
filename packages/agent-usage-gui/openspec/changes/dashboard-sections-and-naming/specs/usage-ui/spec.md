# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Sidebar widget data lifecycle and cross-view sync`
- TO: `### Requirement: Glance data lifecycle and cross-view sync`

- FROM: `### Requirement: Sidebar collapsed rail layout`
- TO: `### Requirement: Glance rail layout`

- FROM: `### Requirement: Full usage dialog lifecycle and commands`
- TO: `### Requirement: Dashboard lifecycle and commands`

- FROM: `### Requirement: Full usage dialog keyboard navigation`
- TO: `### Requirement: Dashboard keyboard navigation`

- FROM: `### Requirement: Sidebar expanded pool layout`
- TO: `### Requirement: Glance expanded layout`

- FROM: `### Requirement: Sidebar window details`
- TO: `### Requirement: Glance window details`

- FROM: `### Requirement: Sidebar expanded status and controls`
- TO: `### Requirement: Glance expanded status and controls`

## ADDED Requirements

### Requirement: Dashboard header and section layout
The Dashboard SHALL render a fixed header with the `"Agent Usage"` title, a live `working` badge when > 0, `"Refreshing…"` while busy, a Refresh (`R`) button, and a Close button when hosted in an overlay, with no freshness timestamp in the header. Its scrolling body SHALL render any error banner followed by **Quotas** then **History**, each with a muted uppercase ~22px heading (`QUOTAS`, `HISTORY`) and no accent bar.

#### Scenario: Header omits freshness timestamp and shows refreshing state
- **WHEN** the Dashboard is open and no collection is running
- **THEN** the app header shows `"Agent Usage"`, the Refresh (`R`) button, and the Close button, without an `"updated Xm ago"` timestamp
- **WHEN** a collection is running
- **THEN** the app header displays `"Refreshing…"` and spins the Refresh button icon

#### Scenario: Section order and heading styling
- **WHEN** the Dashboard renders
- **THEN** the **Quotas** section appears above the **History** section, with uppercase `QUOTAS` and `HISTORY` headings rendered in the theme's muted text colour and no accent bar

### Requirement: Quotas section
The **Quotas** section SHALL stay open and SHALL NEVER display range or filter controls. Its header SHALL show a meta line with freshness (`Updated <fmtAgo>`), a pace verdict (`"All windows on pace"` or `"N window(s) need attention"`), and a scope note explaining that 5-hour and weekly windows ignore History range, plus a right-aligned legend (`used`, `projected at reset`, `even pace`). Below, it SHALL render any Antigravity note and a 2-column quota ruler card grid.

#### Scenario: Quotas header shows freshness, verdict, and legend
- **WHEN** usage data is loaded and 2 non-subdued quota rulers have level `tight`, `hot`, or `out`
- **THEN** the Quotas meta line shows the relative update time, `"2 windows need attention"`, and the scope note, and the legend displays `used`, `projected at reset`, and `even pace`

#### Scenario: Quotas is unaffected by History range or filters
- **WHEN** the user changes the History range or selects an agent or project filter
- **THEN** the Quotas section displays the same quota rulers and shows no range or filter controls

### Requirement: History section disclosure and controls
**History** SHALL start collapsed on every Dashboard open (in-memory only). Collapsed, it SHALL show `▸`, `HISTORY`, and a summary of range, active filters, tokens, cost, and hints, hiding range tabs and filters. Expanded, it SHALL show `▾`, scope + hints, right-aligned range tabs (`24h`/`7d`/`30d`/`All`), and a second row with agent pills and a project slot. Clicking the heading toggles; clicking range tabs SHALL NOT toggle; collapsing preserves range and filters.

#### Scenario: History starts collapsed with summary on Dashboard open
- **WHEN** the Dashboard opens with loaded usage data
- **THEN** History is collapsed with a `▸` chevron, shows the active range, total tokens, cost, and `H to expand` in its summary line, and hides the range tabs, filter row, and body

#### Scenario: Expanding History reveals range tabs, filters, and body
- **WHEN** the user clicks the collapsed History heading row or presses `h`
- **THEN** History expands with a `▾` chevron, displays the segmented range tabs on the right of the header and the agent pills and project slot below, and renders the History body

#### Scenario: Clicking range tabs does not collapse History
- **WHEN** History is expanded and the user clicks the `30d` range tab
- **THEN** the active range changes to `30d` and History remains expanded

#### Scenario: Collapsing preserves active filters and names them in summary
- **WHEN** the user filters History to `Codex` and collapses History
- **THEN** the collapsed summary includes `Codex`, the filtered token and cost totals, and the hint `H to expand · Esc clears a filter`

### Requirement: History KPIs and stacked activity chart
When **History** is expanded, it SHALL render 4 KPI cards (`TOKENS`, `EST. VALUE`, `REPLIES`, `PROJECTS`) followed by a stacked bar chart by agent (`USAGE OVER TIME`) with hover readout and x-axis ticks scoped to the active range and filters.

#### Scenario: Hovering a bar shows per-agent bucket details
- **WHEN** History is expanded and the user hovers over a non-empty bar in the Usage Over Time chart
- **THEN** the chart header displays that bucket's timestamp, total tokens, estimated cost, and non-zero per-agent token breakdown

### Requirement: History breakdown columns and activity heatmap
When **History** is expanded, below the chart it SHALL render a 3-column breakdown — Projects (up to 10 filter rows with mini bars and a `↗` space-jump button), Models (up to 6 per agent), and Biggest Sessions (up to 7 rows) — followed by the 26-week activity heatmap labelled `"last 26 weeks, whatever the range"` (following active filters, not range), tinted by active agent or theme accent with summary stats and hover readout.

#### Scenario: Clicking a project's jump button switches to its open space
- **WHEN** a listed project matches the `cwd` of a pane in an open Herdr space and the user clicks its `↗` button
- **THEN** the mod runs `space.select` for that space and closes the Dashboard overlay without toggling `projectFilter`

#### Scenario: Heatmap scope note clarifies independence from range
- **WHEN** History is expanded on any selected range (`24h`, `7d`, `30d`, or `All`)
- **THEN** the Activity heatmap displays `"last 26 weeks, whatever the range"` and reflects active agent/project filters without narrowing to the selected range

## MODIFIED Requirements

### Requirement: Mod registration, dialog overlay, and keybinding
The package SHALL register `agent-usage-gui` as a Herdr dialog overlay (`width: 1160`, `height: 0.9`, `place: "none"`) with a command palette entry in group `"Usage"` invoking `mod.open`, and ship `keys.json` binding global `cmd-shift-u` to `mod.open:agent-usage-gui`. When mounted with `props.role === "side"`, the mod SHALL render the Glance view instead of the Dashboard.

#### Scenario: Opening via keybinding or command palette
- **WHEN** the user presses `Cmd+Shift+U` or selects `"Agent Usage (Claude, Codex, Antigravity)"` from the palette
- **THEN** Herdr opens `agent-usage-gui` and renders the Dashboard in a dialog overlay

#### Scenario: Mounting as a sidebar block
- **WHEN** a layout mounts `agent-usage-gui` with `props: { "role": "side" }`
- **THEN** the mod delegates initialization and rendering to the compact Glance view

### Requirement: Glance data lifecycle and cross-view sync
On init (skipped during `herdr-app check`), Glance SHALL restore limits from shared state (`agent-usage-gui.limits`) or `~/.local/state/agent-usage-gui/snapshot.json`, then run `collect.mjs --limits`. It SHALL poll `--limits` every 60 seconds while active and visible, sync newer limits via shared state, and run `--limits --force` on refresh click without opening the Dashboard. Background polls SHALL notify the view on start and surface a subtle refreshing state without showing the spinner; only manual refresh clicks SHALL display the spinner. A poll still in flight after 30 seconds SHALL be treated as lost and SHALL NOT block later polls or pin the refreshing state or spinner.

#### Scenario: Dialog collection refreshes the sidebar without waiting for the 60s poll
- **WHEN** the Dashboard completes a full collection and publishes newer limits to `agent-usage-gui.limits`
- **THEN** Glance updates its rows and pools from shared state on its next render

#### Scenario: Background poll does not show the refresh spinner
- **WHEN** an init or 60-second background `--limits` poll is in flight
- **THEN** Glance re-renders with the refreshing state (inline `"Refreshing…"` text in `expanded` mode, pulsing opacity on the refresh icon in `rail` mode, and `"Refreshing usage…"` tooltip in both), while the refresh button continues to show the static refresh icon rather than the spinner

#### Scenario: Manual refresh does not open the dialog
- **WHEN** the user clicks the refresh button in Glance
- **THEN** click propagation is stopped, the refresh button displays the spinner (and `"Refreshing…"` in `expanded` mode) until the forced `--limits --force` poll finishes, and the Dashboard does not open

#### Scenario: Lost poll does not pin the spinner
- **WHEN** a poll's task is dropped before it finishes and more than 30 seconds pass
- **THEN** the next background poll or manual refresh runs normally, and Glance clears both the refreshing state and the spinner

### Requirement: Glance rail layout
When the sidebar layout width is narrower than `160px`, Glance SHALL render its compact vertical `rail` layout showing up to 3 agent rows (icon, rounded percentage, and thin track) above the refresh button, with `8px` bottom padding. During a background poll, the rail refresh button SHALL gently pulse the static refresh icon's opacity and show `"Refreshing usage…"` in its tooltip; when idle, its tooltip SHALL include the relative last-updated time when loaded. Clicking elsewhere on the rail SHALL open the Dashboard.

#### Scenario: Collapsed sidebar switches to rail mode
- **WHEN** the sidebar column width is narrower than `160px`
- **THEN** Glance renders the vertical `rail` layout instead of the `expanded` layout

#### Scenario: Rail refresh button reflects background poll
- **WHEN** a background `--limits` poll is in flight in `rail` mode
- **THEN** the refresh button shows the static refresh icon with pulsing opacity and its tooltip reads `Refreshing usage…`

#### Scenario: Rail refresh button tooltip shows last-updated time
- **WHEN** no poll is in flight, limits were updated 2 minutes ago, and the user hovers the refresh button in `rail` mode
- **THEN** the tooltip displays the relative last-updated time (e.g., `Refresh usage limits · updated 2m ago`)

### Requirement: Dashboard lifecycle and commands
On init (skipped during `herdr-app check`), the Dashboard host SHALL restore `~/.local/state/agent-usage-gui/snapshot.json` if valid (`v: 1`), run `collect.mjs`, apply its output, and auto-refresh every 3 minutes while active and visible. It SHALL NOT write `snapshot.json`; the collector persists it. It SHALL handle mod commands `"refresh"` and range IDs (`"day"`, `"week"`, `"month"`, `"all"`), routing range commands to History.

#### Scenario: Snapshot renders immediately while fresh collection runs
- **WHEN** the Dashboard opens and a valid `v: 1` `snapshot.json` exists
- **THEN** the Dashboard displays the cached usage immediately and refreshes in place once `collect.mjs` finishes

#### Scenario: Dialog does not write the snapshot
- **WHEN** the Dashboard finishes a full collection
- **THEN** it renders the collector's stdout and leaves `snapshot.json` to the collector, without writing that file itself

#### Scenario: Range mod command updates History range
- **WHEN** the Dashboard receives mod command `"month"`
- **THEN** the History section switches its active range to `"month"` without expanding if collapsed

### Requirement: Dashboard keyboard navigation
Without modifier keys, the Dashboard SHALL map `r` to a forced collection (`--force`), `h` to toggling the History section expanded/collapsed, `1`–`4` to selecting History ranges (`24h`, `7d`, `30d`, `All`) without expanding History, and `Escape` to clearing `projectFilter` first, then `agentFilter`, and closing the overlay when neither filter is active. `Escape` SHALL NEVER collapse History.

#### Scenario: Layered Escape dismissal
- **WHEN** History is expanded with both a project filter and an agent filter active, and the user presses `Escape` three times
- **THEN** the first press clears the project filter, the second clears the agent filter, and the third closes the Dashboard overlay without collapsing History first

#### Scenario: Pressing R forces a fresh collection
- **WHEN** the Dashboard has focus and the user presses `r`
- **THEN** the Dashboard runs `collect.mjs --force` (bypassing the Antigravity quota TTL), and the collector updates the snapshot

#### Scenario: Pressing 1–4 while History is collapsed updates the summary
- **WHEN** History is collapsed and the user presses `3`
- **THEN** the History range switches to `30d`, the collapsed summary updates to show `Last 30 days` and its token/cost totals, and History remains collapsed

#### Scenario: Pressing H toggles History
- **WHEN** the Dashboard has focus and the user presses `h`
- **THEN** History toggles between collapsed and expanded

### Requirement: Glance expanded layout
When the sidebar layout width is at least `160px`, Glance SHALL render its `expanded` layout showing, for each Glance pool, a name line (agent icon and label) above a row holding the pool's 5h window on the left and its 7d window on the right, in equal halves. The expanded container SHALL include extra bottom padding (`14px` on the outer wrapper plus `2px` on the list, vs `6px` top wrapper padding) so the bottom quota bar has clear breathing room above the lower edge of the sidebar block.

#### Scenario: Both windows are visible for every agent
- **WHEN** limits contain Claude (5h `25%`, 7d `40%`) and Codex (short `10%`, 7d `55%`)
- **THEN** Glance `expanded` shows a Claude name line with `5h 25%` and `7d 40%` beneath it, and a Codex name line with `5h 10%` and `7d 55%` beneath it

#### Scenario: Stale pool is dimmed
- **WHEN** a pool is stale
- **THEN** its label, percentages, fills, and pace ticks render in the dim text colour instead of pace colours

### Requirement: Glance window details
Each window in Glance `expanded` SHALL show its tag, rounded percentage coloured by pace level, a reset label, and a track with used fill and even-pace tick. Hovering a window SHALL show a tooltip with used %, even pace, projected % at reset when known, and reset time.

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

### Requirement: Glance expanded status and controls
The first pool's name line SHALL end with the refresh button and SHALL NOT display a working-agent dot or count. Before the refresh button, it SHALL display `"Refreshing…"` in dim text while any poll is in flight, and otherwise SHALL always display the `fmtAgo` relative last-updated timestamp in dim text once limits have been loaded. The refresh button tooltip SHALL display `"Refreshing usage…"` while a poll is in flight and otherwise include the relative last-updated time when known. With no pools, Glance SHALL show the loading or error text with the refresh button. Clicking elsewhere on Glance SHALL open the Dashboard.

#### Scenario: Fresh limits show relative timestamp
- **WHEN** no poll is in flight, Glance `expanded` shows at least one pool, and limits were last updated 30 seconds ago
- **THEN** the right end of the first pool's name line shows `just now` in dim text beside the refresh button, and no pulsing working-agent dot or count is rendered

#### Scenario: Older limits show relative timestamp
- **WHEN** no poll is in flight, Glance `expanded` shows at least one pool, and limits were last updated 7 minutes ago
- **THEN** the right end of the first pool's name line shows `7m ago` in dim text beside the refresh button

#### Scenario: No timestamp before limits load
- **WHEN** no poll is in flight and limits have not been loaded yet
- **THEN** the first pool's name line shows no timestamp

#### Scenario: In-flight poll replaces timestamp with Refreshing text
- **WHEN** a background or manual `--limits` poll is in flight and Glance `expanded` shows at least one pool
- **THEN** the status slot beside the refresh button shows `Refreshing…` in dim text, and the refresh button tooltip reads `Refreshing usage…`

#### Scenario: Tooltip still shows the last-updated time when fresh
- **WHEN** no poll is in flight, limits were last updated 30 seconds ago, and the user hovers the refresh button in Glance `expanded`
- **THEN** the tooltip reads `Refresh usage limits · updated just now`

#### Scenario: Refresh button stays reachable
- **WHEN** Glance `expanded` shows at least one pool
- **THEN** the refresh button appears at the right end of the first pool's name line, and clicking it runs a forced refresh without opening the Dashboard

#### Scenario: Clicking the widget opens the dialog
- **WHEN** the user clicks Glance `expanded` outside the refresh button
- **THEN** the Dashboard opens

## REMOVED Requirements

### Requirement: Dialog quotas, toolbar, and stacked activity chart
**Reason**: Replaced by the split Dashboard layout with separate **Quotas** and collapsible **History** sections (`Dashboard header and section layout`, `Quotas section`, `History section disclosure and controls`, and `History KPIs and stacked activity chart`).
**Migration**: Move quota cards and freshness/legend into the Quotas section; move range tabs, agent/project filters, KPIs, and the stacked activity chart into the collapsible History section.

### Requirement: Dialog breakdown columns and activity heatmap
**Reason**: Replaced by `History breakdown columns and activity heatmap` inside the collapsible History section, adding the explicit heatmap range-independence label.
**Migration**: Render the breakdown columns and 26-week activity heatmap inside the expanded History section.
