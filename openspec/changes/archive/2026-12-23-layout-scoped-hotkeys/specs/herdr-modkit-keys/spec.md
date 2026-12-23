## MODIFIED Requirements

### Requirement: Daily Driver shortcuts
The layout SHALL provide Cmd+N, Cmd+T and Cmd+Shift+U in the `layout:daily-driver-layout` section of its own `keys.json`, so they apply only while that layout is active. Installing the layout with hotkeys SHALL NOT add global shortcuts. Installing Agent Usage or Quota Lab alone SHALL leave global shortcuts unchanged.

#### Scenario: Other layouts keep their bindings
- **WHEN** the user installs the layout with hotkeys
- **THEN** the shortcuts are written to `layout:daily-driver-layout` and the `global` section is unchanged

#### Scenario: Upgrade from global shortcuts
- **WHEN** the user installs the layout with hotkeys and a saved backup contains a `global` section
- **THEN** global keys still set to the old Daily Driver bindings return to their saved values, user overrides are preserved, and the shortcuts are bound to the layout with a new backup

#### Scenario: Remove global shortcuts without upgrading
- **WHEN** a saved backup contains a `global` section and the user removes the layout or runs `remove daily-driver-hotkeys`
- **THEN** prior global bindings are restored and subsequent user overrides are preserved
