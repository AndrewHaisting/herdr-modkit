## MODIFIED Requirements

### Requirement: Dialog quotas, toolbar, and stacked activity chart
Under a fixed header (title, live `working` badge when > 0, updated time, Refresh button, close button), the dialog SHALL render: paired quota time charts by pool and any Antigravity error/stale note, a toolbar with range tabs, agent filter pills, active project chip, and 4 KPI cards (`TOKENS`, `EST. VALUE`, `REPLIES`, `PROJECTS`), and a stacked bar chart by agent with hover readout and x-axis ticks.

#### Scenario: Hovering a bar shows per-agent bucket details
- **WHEN** the user hovers over a non-empty bar in the Usage Over Time chart
- **THEN** the chart header displays that bucket's timestamp, total tokens, estimated cost, and non-zero per-agent token breakdown

## ADDED Requirements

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
