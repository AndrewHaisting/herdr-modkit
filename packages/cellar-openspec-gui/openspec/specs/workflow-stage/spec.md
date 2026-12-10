# workflow-stage Specification

## Purpose

Shows where an OpenSpec change stands, and whether the agent beside it is running an OpenSpec workflow on it right now, so the reader doesn't have to check the agent's pane.

## Requirements

### Requirement: Stage from files
When the viewer shows a change, it SHALL show one stage worked out from the change's files: Archived when the change is archived; otherwise Drafting when proposal, any delta spec, or tasks is missing; otherwise Ready to apply when no task is done, Applying when some are, and Applied when all are.

#### Scenario: Archived change
- **WHEN** the change folder is inside `openspec/changes/archive/`
- **THEN** the stage is Archived, whatever its tasks say

#### Scenario: Missing artifact
- **WHEN** an active change has `proposal.md` and `tasks.md` but no delta spec
- **THEN** the stage is Drafting

#### Scenario: Ready to apply
- **WHEN** an active change has a proposal, a delta spec and a task list with 5 items, none done
- **THEN** the stage is Ready to apply

#### Scenario: Partway through
- **WHEN** the same change has 2 of 5 items done
- **THEN** the stage is Applying, shown with `2/5`

#### Scenario: All tasks done
- **WHEN** all 5 items are done and the change is not archived
- **THEN** the stage is Applied

#### Scenario: Task list without items
- **WHEN** an active change has a proposal, a delta spec and a `tasks.md` with no checkbox items
- **THEN** the stage is Ready to apply

### Requirement: Stage follows edits
The stage from files SHALL update when the change's files change on disk, without the viewer being reopened.

#### Scenario: Agent ticks a task
- **WHEN** the viewer shows a change at stage Ready to apply and a task in `tasks.md` is ticked on disk
- **THEN** the shown stage becomes Applying with the new count

#### Scenario: Change is archived
- **WHEN** the viewer is open on a change and the change is moved into the archive
- **THEN** the stage shown for the archived change is Archived

### Requirement: Only changes have a stage
The viewer SHALL show a stage only for a change: in the header when it is showing a change, and on each active change's row in the project navigator. A single Markdown file or spec outside a change SHALL show no stage. A change at stage Drafting SHALL show no stage pill in either place, since every new change starts there.

#### Scenario: Main spec file
- **WHEN** the viewer shows `openspec/specs/user-auth/spec.md`
- **THEN** no stage is shown

#### Scenario: Navigator rows
- **WHEN** the navigator lists an active change at stage Ready to apply and a spec
- **THEN** the change's row shows a `READY TO APPLY` pill and the spec's row shows no stage

#### Scenario: Drafting change
- **WHEN** the viewer shows an active change that has no `tasks.md` yet
- **THEN** its header and its navigator row show no stage pill

### Requirement: Live stage of the tab's agent
When the agent terminal in the viewer's tab has an `openspec.stage` label with a known value, the viewer SHALL show the agent's name and that stage as in progress, such as "Claude · applying". Known values are `explore`, `propose`, `apply`, `archive`, `sync`, `update` and `verify`.

#### Scenario: Agent is applying
- **WHEN** the tab's agent is Claude Code and its terminal has the label `openspec.stage=apply`
- **THEN** the viewer shows "Claude · applying" next to the stage from files

#### Scenario: Unknown value
- **WHEN** the label is `openspec.stage=dance`
- **THEN** no live stage is shown

#### Scenario: Label removed
- **WHEN** the label is removed from the terminal while the viewer is open
- **THEN** the live stage disappears without the viewer being reopened

### Requirement: Live stage matches the change
When the agent's terminal also has an `openspec.change` label, the viewer SHALL show the live stage only if that label equals the name of the change being shown. With no `openspec.change` label, the viewer SHALL show the live stage for whatever change it shows.

#### Scenario: Agent works on another change
- **WHEN** the viewer shows `add-x` and the agent's labels are `openspec.stage=apply` and `openspec.change=add-y`
- **THEN** no live stage is shown

#### Scenario: Agent works on this change
- **WHEN** the viewer shows the archived change `2026-01-01-add-x` and the agent's labels are `openspec.stage=archive` and `openspec.change=add-x`
- **THEN** the live stage is shown, since the change's name without the date is `add-x`

#### Scenario: No change label
- **WHEN** the agent's only OpenSpec label is `openspec.stage=propose`
- **THEN** the live stage is shown for the change being viewed

### Requirement: Which agent's stage is shown
The live stage SHALL come from the same terminal the viewer sends review comments to: the terminal the viewer was opened from while it is still live, otherwise the first agent in the viewer's tab. With no such terminal, no live stage is shown.

#### Scenario: No agent in the tab
- **WHEN** the viewer's tab has no agent and it was not opened from a live terminal
- **THEN** no live stage is shown, and the stage from files still is
