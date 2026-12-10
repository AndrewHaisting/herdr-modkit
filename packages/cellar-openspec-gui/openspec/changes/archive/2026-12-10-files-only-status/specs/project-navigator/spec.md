## MODIFIED Requirements

### Requirement: Change rows
Each active change row SHALL show, in order, the changed-here dot when the change has one, the change's name, and its stage word on the right. A row SHALL show no badges, no legend, and nothing about agents or terminals.

#### Scenario: Change being applied
- **WHEN** an active change has some tasks done and files under it uncommitted
- **THEN** its row shows a green dot, its name, and its task count with a small progress bar

#### Scenario: Change still being drafted
- **WHEN** an active change has no tasks file yet and its files are uncommitted
- **THEN** its row shows a green dot, its name and `Drafting`

#### Scenario: Agent running a workflow
- **WHEN** a terminal in this worktree has the labels `openspec.stage=apply` and `openspec.change=add-x`
- **THEN** the `add-x` row looks the same as it would without those labels

### Requirement: In-progress changes lead
Active changes with the changed-here dot SHALL be listed before the other active changes; otherwise changes keep their folder-name order.

#### Scenario: One change in progress
- **WHEN** `add-a` and `add-b` are active and only `add-b` has uncommitted files
- **THEN** `add-b` is listed before `add-a`

## ADDED Requirements

### Requirement: Changed-here dot
A change row SHALL show a green dot before the name when any file under the change differs from the base branch in this checkout: modified or untracked in the worktree, or different between the base and the current commit. When every file under the change matches the base, the row SHALL show no dot.

#### Scenario: Uncommitted edits
- **WHEN** a file under `add-x` is modified and not committed
- **THEN** the `add-x` row shows the green dot

#### Scenario: Committed on the branch
- **WHEN** `add-x` was added in a commit on this branch and nothing under it is uncommitted
- **THEN** the `add-x` row shows the green dot

#### Scenario: Matches the base
- **WHEN** `add-x` is on the base branch and nothing under it is modified or untracked
- **THEN** the `add-x` row shows no dot

#### Scenario: Dot follows the files
- **WHEN** the navigator is shown and the uncommitted edits under `add-x` are committed to the base branch
- **THEN** the dot on the `add-x` row disappears without the viewer being reopened

## REMOVED Requirements

### Requirement: In-progress badges
**Reason**: The `uncommitted` and `on branch` badges were two words for one fact, and the agent badge came from terminal labels instead of files. Both are replaced by the changed-here dot.
**Migration**: Read the green dot: it is shown in every case where either badge was.
