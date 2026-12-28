## ADDED Requirements

### Requirement: Dialog sections
Under a fixed header (title, live `working` badge when > 0, updated time, Refresh button, close button), the dialog SHALL render a **Limits** section with paired quota time charts by pool and any Antigravity error or stale note, then a **Usage** section, then the Activity heatmap.

#### Scenario: Section order
- **WHEN** the dialog renders with usage data
- **THEN** `LIMITS` appears above `USAGE`, and Activity appears last

### Requirement: Usage breakdown and chart
The Usage section SHALL show a range menu that defaults to 30 days, a breakdown card and a stacked bar chart, both covering the selected range. The breakdown SHALL switch between model (the default), project and agent, and each row's color SHALL match its segments in the bars. The chart SHALL show total tokens and cost for the range, a token scale and a rolling average line. Usage with no known price SHALL show `—` for its cost.

#### Scenario: Expanding a company
- **WHEN** the breakdown is by model and the user clicks a company
- **THEN** its models appear beneath it, and its bar segments split into one shade per model

#### Scenario: Hovering a bar
- **WHEN** the user hovers over a bar
- **THEN** a tooltip shows its date, the tokens and cost of each segment, the total and the rolling average, while the breakdown and chart totals stay on the range

#### Scenario: Hovering a breakdown row
- **WHEN** the user hovers over a breakdown row
- **THEN** the other segments in the bars dim

### Requirement: Activity heatmap
Below the Usage section, the dialog SHALL render a 26-week activity heatmap across all agents and projects, whatever range is selected, with summary stats and a per-cell hover readout.

#### Scenario: Changing the range
- **WHEN** the user selects another range
- **THEN** the heatmap does not change

## MODIFIED Requirements

### Requirement: Full usage dialog keyboard navigation
Without modifier keys, the dialog SHALL map `1`–`4` to `24h`, `7d`, `30d`, and `All` ranges, `r` to a forced collection (`--force`), and `Escape` to close an open menu, or the overlay when no menu is open.

#### Scenario: Escape closes a menu first
- **WHEN** the range menu is open and the user presses `Escape` twice
- **THEN** the first press closes the menu and the second closes the dialog overlay

#### Scenario: Pressing R forces a fresh collection
- **WHEN** the dialog has focus and the user presses `r`
- **THEN** the dialog runs `collect.mjs --force` (bypassing the Antigravity quota TTL), and the collector updates the snapshot

### Requirement: Bundled agent icons
The usage panel SHALL use bundled SVGs for Claude, ChatGPT, and Antigravity matching the custom sidebar. The panel SHALL display `codex` usage as ChatGPT in labels, tooltips and the agent breakdown.

#### Scenario: An agent icon is rendered
- **WHEN** the sidebar widget or dashboard renders an agent icon
- **THEN** Claude uses the terracotta pixel-art icon, ChatGPT uses the white knot at 80% opacity, and Antigravity uses the gradient arch

## REMOVED Requirements

### Requirement: Dialog quotas, toolbar, and stacked activity chart
**Reason**: Replaced by the Limits, Usage and Activity sections.

### Requirement: Dialog breakdown columns and activity heatmap
**Reason**: Replaced by the Limits, Usage and Activity sections.
