## MODIFIED Requirements

### Requirement: Mod registration, dialog overlay, and keybinding
The package SHALL register `agent-usage-gui` as a Herdr dialog overlay (`width: 1160`, `height: 0.9`, `place: "none"`) with a command palette entry in group `"Usage"` invoking `mod.open`, and ship `keys.json` binding global `cmd-shift-u` to `mod.open:agent-usage-gui`. When mounted with `props.role === "side"`, the mod SHALL render the sidebar widget instead of the dialog.

#### Scenario: Opening via keybinding or command palette
- **WHEN** the user presses `Cmd+Shift+U` or selects `"Agent Usage (Claude, ChatGPT, Antigravity)"` from the palette
- **THEN** Herdr opens `agent-usage-gui` as a dialog overlay

#### Scenario: Mounting as a sidebar block
- **WHEN** a layout mounts `agent-usage-gui` with `props: { "role": "side" }`
- **THEN** the mod delegates initialization and rendering to the compact sidebar glance view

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
