# usage-ui Specification

## Purpose

Defines the Herdr integration, compact sidebar widget, and full usage dashboard dialog for `agent-usage-gui`.

## ADDED Requirements

### Requirement: Mod registration, dialog overlay, and keybinding
The package SHALL register `agent-usage-gui` as a Herdr dialog overlay (`width: 1160`, `height: 0.9`, `place: "none"`) with a command palette entry in group `"Usage"` invoking `mod.open`, and ship `keys.json` binding global `cmd-shift-u` to `mod.open:agent-usage-gui`. When mounted with `props.role === "side"`, the mod SHALL render the sidebar widget instead of the dialog.

#### Scenario: Opening via keybinding or command palette
- **WHEN** the user presses `Cmd+Shift+U` or selects `"Agent Usage (Claude, Codex, Antigravity)"` from the palette
- **THEN** Herdr opens `agent-usage-gui` as a dialog overlay

#### Scenario: Mounting as a sidebar block
- **WHEN** a layout mounts `agent-usage-gui` with `props: { "role": "side" }`
- **THEN** the mod delegates initialization and rendering to the compact sidebar glance view

### Requirement: Sidebar widget data lifecycle and cross-view sync
On init (skipped during `herdr-app check`), the sidebar widget SHALL restore limits from shared state (`agent-usage-gui.limits`) or `~/.local/state/agent-usage-gui/snapshot.json`, then run `collect.mjs --limits`. It SHALL poll `--limits` every 60 seconds while the window is active and visible, sync newer limits via shared state, and run `--limits --force` on refresh click without opening the dialog.

#### Scenario: Dialog collection refreshes the sidebar without waiting for the 60s poll
- **WHEN** the dialog completes a full collection and publishes newer limits to `agent-usage-gui.limits`
- **THEN** the sidebar widget updates its rows from shared state on its next render

#### Scenario: Manual refresh does not open the dialog
- **WHEN** the user clicks the refresh button in the sidebar widget
- **THEN** click propagation is stopped, a forced `--limits --force` poll runs, and the dialog does not open

### Requirement: Sidebar expanded layout
When the sidebar layout width is at least `160px`, the sidebar widget SHALL render rows with agent icon, label, optional non-`7d` window tag, progress track with even-pace tick, and rounded percentage, plus a footer showing the hovered (or most urgent) row's forecast text, a pulsing count of `working` agents when > 0, and the refresh button. Clicking elsewhere on the widget SHALL open the full dialog.

#### Scenario: Hovering a sidebar row previews its forecast
- **WHEN** the user hovers over the Codex row in the expanded sidebar
- **THEN** the footer displays Codex's forecast text instead of the default most-urgent row

### Requirement: Sidebar collapsed rail layout
When the sidebar layout width is narrower than `160px`, the sidebar widget SHALL render a compact vertical rail showing up to 3 agent rows (icon, rounded percentage, and thin track) above the refresh button. Clicking elsewhere on the rail SHALL open the full dialog.

#### Scenario: Collapsed sidebar switches to rail mode
- **WHEN** the sidebar column width is narrower than `160px`
- **THEN** the widget renders the vertical rail layout instead of expanded rows

### Requirement: Full usage dialog lifecycle and commands
On init (skipped during `herdr-app check`), the dialog SHALL restore `~/.local/state/agent-usage-gui/snapshot.json` if valid (`v: 1`), run a full `collect.mjs` scan, persist the snapshot, and auto-refresh every 3 minutes while active and visible. It SHALL also handle mod commands `"refresh"` and range IDs (`"day"`, `"week"`, `"month"`, `"all"`).

#### Scenario: Snapshot renders immediately while fresh collection runs
- **WHEN** the dialog opens and a valid `v: 1` `snapshot.json` exists
- **THEN** the dialog displays the cached usage immediately and refreshes in place once `collect.mjs` finishes

### Requirement: Full usage dialog keyboard navigation
Without modifier keys, the dialog SHALL map `1`–`4` to `24h`, `7d`, `30d`, and `All` ranges, `r` to a forced collection (`--force`), and `Escape` to clear `projectFilter` first, then `agentFilter`, and close the overlay when neither filter is active.

#### Scenario: Layered Escape dismissal
- **WHEN** both a project filter and an agent filter are active and the user presses `Escape` three times
- **THEN** the first press clears the project filter, the second clears the agent filter, and the third closes the dialog overlay

#### Scenario: Pressing R forces a fresh collection
- **WHEN** the dialog has focus and the user presses `r`
- **THEN** the dialog runs `collect.mjs --force` (bypassing the Antigravity quota TTL) and updates the snapshot

### Requirement: Dialog quotas, toolbar, and stacked activity chart
Under a fixed header (title, live `working` badge when > 0, updated time, Refresh button, close button), the dialog SHALL render: a 2-column quota card grid (fill bar, projected burn shadow, even-pace tick, status words, `even N%`, and any Antigravity error/stale note), a toolbar with range tabs, agent filter pills, active project chip, and 4 KPI cards (`TOKENS`, `EST. VALUE`, `REPLIES`, `PROJECTS`), and a stacked bar chart by agent with hover readout and x-axis ticks.

#### Scenario: Hovering a bar shows per-agent bucket details
- **WHEN** the user hovers over a non-empty bar in the Usage Over Time chart
- **THEN** the chart header displays that bucket's timestamp, total tokens, estimated cost, and non-zero per-agent token breakdown

### Requirement: Dialog breakdown columns and activity heatmap
Below the chart, the dialog SHALL render a 3-column breakdown — Projects (up to 10 clickable filter rows with agent mini bars and a `↗` jump button when an open Herdr space matches the project path), Models (grouped by agent, up to 6 per agent), and Biggest Sessions (up to 7 rows) — followed by the 26-week activity heatmap tinted by active agent or theme accent with summary stats and per-cell hover readout.

#### Scenario: Clicking a project's jump button switches to its open space
- **WHEN** a listed project matches the `cwd` of a pane in an open Herdr space and the user clicks its `↗` button
- **THEN** the mod runs `space.select` for that space and closes the dialog overlay without toggling `projectFilter`
