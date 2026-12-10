# workflow-stage Specification

## Purpose

Shows where an OpenSpec change stands, worked out only from its files on disk, so the reader can tell at a glance what's next for it.

## Requirements

### Requirement: Stage from files
When the viewer shows a change, it SHALL show one stage worked out from the change's files: Archived when the change is archived; otherwise Drafting when proposal, any delta spec, or tasks is missing; otherwise Ready to apply when no task is done, Applying when some are, and Ready to archive when all are.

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
- **THEN** the stage is Ready to archive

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
The viewer SHALL show a stage only for a change: as a pill in the header when it is showing a change, and as a short word on each active change's row in the project navigator. A single Markdown file or spec outside a change SHALL show no stage. A change at stage Drafting SHALL show no pill in the header, and the word `Drafting` on its navigator row.

#### Scenario: Main spec file
- **WHEN** the viewer shows `openspec/specs/user-auth/spec.md`
- **THEN** no stage is shown

#### Scenario: Header pill
- **WHEN** the viewer shows an active change at stage Ready to archive
- **THEN** its header shows a `READY TO ARCHIVE` pill

#### Scenario: Navigator rows
- **WHEN** the navigator lists active changes at stages Ready to apply, Applying with 2 of 5 tasks done, and Ready to archive, and a spec
- **THEN** the change rows show `Ready`, `2/5` with a small progress bar, and `Archive`, and the spec's row shows no stage

#### Scenario: Drafting change
- **WHEN** the viewer shows an active change that has no `tasks.md` yet
- **THEN** its header shows no stage pill, and its navigator row shows `Drafting`
