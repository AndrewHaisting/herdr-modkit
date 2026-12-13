## ADDED Requirements

### Requirement: Weekly limit on the 5H chart
The dashboard SHALL mark a future weekly cap on the same pool’s 5H chart only when both forecasts are available and the weekly cap precedes the 5H reset and any projected 5H cap.

#### Scenario: Weekly quota runs out first
- **WHEN** weekly usage is projected to reach its limit first within the current 5H window
- **THEN** the 5H header counts down to the weekly limit, a vertical marker shows its time on hover, the short forecast ends there, and shading extends to the earlier reset

#### Scenario: No earlier weekly cutoff
- **WHEN** either forecast is unavailable, the weekly forecast stays below the cap, or the weekly cap coincides with or follows the first short deadline
- **THEN** the 5H card retains its own judgement and chart
