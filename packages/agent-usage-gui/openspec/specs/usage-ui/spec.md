# usage-ui Specification

## Purpose

Defines the Herdr integration, compact sidebar widget, and full usage dashboard dialog for `agent-usage-gui`.

## Requirements

### Requirement: Mod registration, dialog overlay, and keybinding
The package SHALL register `agent-usage-gui` as a Herdr dialog overlay (`width: 1160`, `height: 0.9`, `place: "none"`) with a command palette entry in group `"Usage"` invoking `mod.open`, and ship `keys.json` binding global `cmd-shift-u` to `mod.open:agent-usage-gui`. When mounted with `props.role === "side"`, the mod SHALL render the sidebar widget instead of the dialog.

#### Scenario: Opening via keybinding or command palette
- **WHEN** the user presses `Cmd+Shift+U` or selects `"Agent Usage (Claude, ChatGPT, Antigravity)"` from the palette
- **THEN** Herdr opens `agent-usage-gui` as a dialog overlay

#### Scenario: Mounting as a sidebar block
- **WHEN** a layout mounts `agent-usage-gui` with `props: { "role": "side" }`
- **THEN** the mod delegates initialization and rendering to the compact sidebar glance view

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
When the sidebar layout width is narrower than `160px`, the sidebar widget SHALL render a compact vertical rail above the refresh button, with `8px` bottom padding. The rail SHALL show the first 3 agent rows in glance headroom order, each with an icon, a rounded percentage, and a thin track. During a background poll, the rail refresh button SHALL gently pulse the static refresh icon's opacity and show `"Refreshing usage…"` in its tooltip; when idle, its tooltip SHALL include the relative last-updated time when loaded. Clicking elsewhere on the rail SHALL open the full dialog.

#### Scenario: Collapsed sidebar switches to rail mode
- **WHEN** the sidebar column width is narrower than `160px`
- **THEN** the widget renders the vertical rail layout instead of expanded rows

#### Scenario: Rail follows headroom order
- **WHEN** ChatGPT has the most pace headroom
- **THEN** ChatGPT's row is the top row of the rail

#### Scenario: Rail refresh button reflects background poll
- **WHEN** a background `--limits` poll is in flight in rail mode
- **THEN** the refresh button shows the static refresh icon with pulsing opacity and its tooltip reads `Refreshing usage…`

#### Scenario: Rail refresh button tooltip shows last-updated time
- **WHEN** no poll is in flight, limits were updated 2 minutes ago, and the user hovers the refresh button in rail mode
- **THEN** the tooltip displays the relative last-updated time (e.g., `Refresh usage limits · updated 2m ago`)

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

### Requirement: Dialog quotas, toolbar, and stacked activity chart
Under a fixed header (title, live `working` badge when > 0, updated time, Refresh button, close button), the dialog SHALL render: paired quota time charts by pool and any Antigravity error/stale note, a toolbar with range tabs, agent filter pills, active project chip, and 4 KPI cards (`TOKENS`, `EST. VALUE`, `REPLIES`, `PROJECTS`), and a stacked bar chart by agent with hover readout and x-axis ticks.

#### Scenario: Hovering a bar shows per-agent bucket details
- **WHEN** the user hovers over a non-empty bar in the Usage Over Time chart
- **THEN** the chart header displays that bucket's timestamp, total tokens, estimated cost, and non-zero per-agent token breakdown

### Requirement: Dialog breakdown columns and activity heatmap
Below the chart, the dialog SHALL render a 3-column breakdown — Projects (up to 10 clickable filter rows with agent mini bars and a `↗` jump button when an open Herdr space matches the project path), Models (grouped by agent, up to 6 per agent), and Biggest Sessions (up to 7 rows) — followed by the 26-week activity heatmap tinted by active agent or theme accent with summary stats and per-cell hover readout.

#### Scenario: Clicking a project's jump button switches to its open space
- **WHEN** a listed project matches the `cwd` of a pane in an open Herdr space and the user clicks its `↗` button
- **THEN** the mod runs `space.select` for that space and closes the dialog overlay without toggling `projectFilter`

### Requirement: Sidebar expanded pool layout
When the sidebar layout width is at least `160px`, the sidebar widget SHALL render each sidebar pool in glance headroom order. Each pool SHALL have a name line (agent icon and label) above a row holding the pool's 5h window on the left and its 7d window on the right, in equal halves. The expanded container SHALL include extra bottom padding (`14px` on the outer wrapper plus `2px` on the list, vs `6px` top wrapper padding) so the bottom quota bar has clear breathing room above the lower edge of the sidebar block.

#### Scenario: Both windows are visible for every agent
- **WHEN** limits contain Claude (5h `25%`, 7d `40%`) and ChatGPT (short `10%`, 7d `55%`)
- **THEN** the expanded sidebar shows a Claude name line with `5h 25%` and `7d 40%` beneath it, and a ChatGPT name line with `5h 10%` and `7d 55%` beneath it

#### Scenario: Most headroom on top
- **WHEN** ChatGPT has more pace headroom than Claude by more than the hysteresis margin
- **THEN** ChatGPT's pool is rendered above Claude's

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
- **WHEN** a window has a percentage and no reset time
- **THEN** that half shows its percentage and fill, no pace tick, and `—` for the reset label

#### Scenario: Hovering a window shows its details
- **WHEN** the user hovers over Claude's 7d half
- **THEN** a tooltip shows the used percentage, even-pace percentage, projected percentage at reset when known, and the reset time

#### Scenario: Window whose reset time has passed
- **WHEN** a window's reading has a reset time that has already passed (for example, Claude's statusline cache before the new 5h window is reported)
- **THEN** that half shows `reset` for the reset label, renders its percentage, fill and tick in the dim text colour with no pace tick, and its tooltip says the percentage is the last reading and the new window has not been reported yet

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

### Requirement: Content-driven sidebar block height

When mounted in a Herdr layout block, the sidebar usage widget SHALL request a block height that fits its rendered content and padding in both expanded and collapsed modes. It SHALL express the requested height in layout pixels and target the block identified by `props.block`, defaulting to `agent-usage-gui`.

#### Scenario: A quota pool appears or disappears

- **WHEN** the visible quota pools change in expanded mode
- **THEN** the widget updates its block height to fit the current rows and padding

#### Scenario: Sidebar mode changes

- **WHEN** the sidebar switches between expanded and collapsed modes
- **THEN** the widget fits the block to the content and padding of the current mode

#### Scenario: Widget uses a custom block ID

- **WHEN** the widget is configured with `props.block` matching its layout block ID
- **THEN** the widget applies its measured height to that block

### Requirement: Bundled agent icons
The usage panel SHALL use bundled SVGs for Claude, ChatGPT, and Antigravity matching the custom sidebar. The panel SHALL display `codex` usage as ChatGPT in labels, filters and tooltips.

#### Scenario: An agent icon is rendered
- **WHEN** the sidebar widget or dashboard renders an agent icon
- **THEN** Claude uses the terracotta pixel-art icon, ChatGPT uses the white knot at 80% opacity, and Antigravity uses the gradient arch

### Requirement: Animated glance reordering
When the glance order changes, each pool (expanded) or row (rail) SHALL slide smoothly from its old slot to its new one using a native eased transition of about `350ms`. Rows SHALL NOT jump or flash. Rows whose slot did not change SHALL stay still. The animation SHALL run natively and SHALL NOT rely on redraw timers.

#### Scenario: Two agents swap places
- **WHEN** a poll makes ChatGPT overtake Claude in the expanded glance
- **THEN** ChatGPT's pool slides up into the top slot while Claude's slides down into ChatGPT's old slot, both over about `350ms` with ease-in-out easing

#### Scenario: Rail reorders smoothly
- **WHEN** the rail order changes
- **THEN** the rail rows slide to their new slots instead of jumping

### Requirement: Paired quota charts
Each visible pool SHALL show equal-width independently bordered 5H and Weekly cards. Each card SHALL repeat the provider identity and duration, and show a right-aligned judgement next to any info icon. Charts SHALL show estimated usage, a current dot, dotted pace, and dashed forecast where available. Short charts SHALL shade alternating whole local hours and weekly charts SHALL shade local midnight to 8am.

#### Scenario: A window is missing
- **WHEN** only one window has a reading
- **THEN** its partner card shows that the reading is unavailable

#### Scenario: Exhaustion is forecast
- **WHEN** the forecast reaches the cap
- **THEN** the chart shows a hollow ring with immediate local-time hover text, clips pace and stripes at the ring, and shows a red wait region through reset

#### Scenario: Exhaustion is observed
- **WHEN** an active window is full
- **THEN** the red wait region starts at the recorded observation, the dot reveals how long ago it was observed, and the judgement shows the provider reset if known

#### Scenario: Hovering the info icon
- **WHEN** the user hovers over a non-exhausted window's info icon
- **THEN** the tooltip immediately explains its specific state, using personalized exhaustion copy only when a local profile supplies the forecast

### Requirement: Weekly limit on the 5H chart
The dashboard SHALL mark a future weekly cap on the same pool’s 5H chart only when both forecasts are available and the weekly cap precedes the 5H reset and any projected 5H cap.

#### Scenario: Weekly quota runs out first
- **WHEN** weekly usage is projected to reach its limit first within the current 5H window
- **THEN** the 5H header counts down to the weekly limit, a vertical marker shows its time on hover, the short forecast ends there, and shading extends to the earlier reset

#### Scenario: No earlier weekly cutoff
- **WHEN** either forecast is unavailable, the weekly forecast stays below the cap, or the weekly cap coincides with or follows the first short deadline
- **THEN** the 5H card retains its own judgement and chart

### Requirement: Quota Lab estimates
The usage package SHALL expose Quota Lab through a command palette entry only. The dialog SHALL show estimates separately by pool and window, using up to twelve recent token rates. Training intervals SHALL span at least two percentage points without crossing a reset or a plan change.

#### Scenario: First open after background polling
- **WHEN** three eligible intervals match local token activity
- **THEN** the dialog shows estimated remaining tokens and capacity using the median rate and the middle half of observed rates for the range

#### Scenario: Backtesting
- **WHEN** another eligible interval arrives after the first three
- **THEN** the dialog measures prediction error using only earlier intervals for that prediction

#### Scenario: OpenCode activity
- **WHEN** the local OpenCode database supplies usage by provider
- **THEN** the dialog shows it separately in seven-day activity and excludes it from subscription estimates

#### Scenario: Understanding the estimates
- **WHEN** the dialog displays a report
- **THEN** a summary describes local quota history and retention, and shows learning progress or output tokens per percentage point for the window with the most samples

### Requirement: Working agent breakdown

The full dashboard SHALL count each working Herdr terminal once by address, including live background subagents. Pane status SHALL take precedence when both sources report a terminal. Hovering the count SHALL show a scrollable workspace breakdown with agent and subagent totals, nested working helpers, activity indicators and available context and Git details.

#### Scenario: Helper with a pane
- **WHEN** a working helper appears in both terminal and pane data
- **THEN** it appears once and clicking it closes the dashboard and focuses its pane

#### Scenario: Working child of an idle agent
- **WHEN** only a background helper is working
- **THEN** the count is one and clicking the helper closes the dashboard and opens its terminal peek

#### Scenario: Work ends
- **WHEN** all reported agents and helpers have stopped working
- **THEN** the header hides the working badge
