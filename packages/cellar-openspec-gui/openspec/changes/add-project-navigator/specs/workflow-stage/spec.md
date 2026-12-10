# Spec Delta

## MODIFIED Requirements

### Requirement: Only changes have a stage
The viewer SHALL show a stage only for a change: in the header when it is showing a change, and on each active change's row in the project navigator. A single Markdown file or spec outside a change SHALL show no stage.

#### Scenario: Main spec file
- **WHEN** the viewer shows `openspec/specs/user-auth/spec.md`
- **THEN** no stage is shown

#### Scenario: Navigator rows
- **WHEN** the navigator lists an active change at stage Ready and a spec
- **THEN** the change's row shows a `READY` pill and the spec's row shows no stage
