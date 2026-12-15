## ADDED Requirements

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
