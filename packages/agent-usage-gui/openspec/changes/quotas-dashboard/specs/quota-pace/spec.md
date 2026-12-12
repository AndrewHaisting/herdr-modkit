## ADDED Requirements

### Requirement: Dashboard quota forecast
Dashboard quota charts SHALL anchor estimated hourly consumption to the provider reading. Short-window pace SHALL be linear. Weekly pace SHALL use a shared profile of active hours across providers from the previous 28 complete local days, weighted by recency and confidence, with smoothing and linear fallback for sparse history.

#### Scenario: Weekly prediction crosses the cap
- **WHEN** a reliable weekly projection reaches full usage before reset
- **THEN** the header, ring, hover time, and wait region share the same predicted exhaustion time

#### Scenario: Early or unavailable reading
- **WHEN** a window is too early, expired, or lacks a usable reset
- **THEN** no exhaustion forecast appears

#### Scenario: Partial hours and daylight saving
- **WHEN** a weekly window intersects partial hours or a daylight saving transition
- **THEN** each local slot contributes in proportion to its actual elapsed time

#### Scenario: Unused Antigravity third-party pool has a weekly reading
- **WHEN** neither third-party window has usage and the weekly reading is available
- **THEN** the dashboard shows the pool subdued and displays both available readings
