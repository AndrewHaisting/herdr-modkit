## MODIFIED Requirements

### Requirement: Sidebar expanded controls
The first pool's name line SHALL end with the refresh button and SHALL NOT display a working-agent dot or count. It SHALL show a subtle `fmtAgo` last-updated timestamp before the button only when limits were last updated more than 5 minutes ago. The refresh button tooltip SHALL include the relative last-updated time when known. With no pools, the widget SHALL show the loading or error text with the refresh button. Clicking elsewhere on the widget SHALL open the full dialog.

#### Scenario: Fresh limits show no timestamp
- **WHEN** the expanded sidebar shows at least one pool and limits were last updated 1 minute ago
- **THEN** the right end of the first pool's name line shows only the refresh button, with no timestamp (no `just now` or `1m ago`)

#### Scenario: Limits at exactly 5 minutes show no timestamp
- **WHEN** limits were last updated exactly 5 minutes ago
- **THEN** the first pool's name line shows no timestamp

#### Scenario: No timestamp before limits load
- **WHEN** limits have not been loaded yet
- **THEN** the first pool's name line shows no timestamp

#### Scenario: First pool line shows last-updated time and refresh button without working-agent indicator
- **WHEN** the expanded sidebar shows at least one pool and limits were last updated 7 minutes ago
- **THEN** the right end of the first pool's name line shows `7m ago` in dim text beside the refresh button, and no pulsing working-agent dot or count is rendered

#### Scenario: Tooltip still shows the last-updated time when fresh
- **WHEN** limits were last updated 30 seconds ago and the user hovers the refresh button in the expanded sidebar
- **THEN** the tooltip reads `Refresh usage limits · updated just now`

#### Scenario: Refresh button stays reachable
- **WHEN** the expanded sidebar shows at least one pool
- **THEN** the refresh button appears at the right end of the first pool's name line, and clicking it runs a forced refresh without opening the dialog

#### Scenario: Clicking the widget opens the dialog
- **WHEN** the user clicks the expanded sidebar outside the refresh button
- **THEN** the full usage dialog opens
