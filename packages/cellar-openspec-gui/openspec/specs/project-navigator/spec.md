# project-navigator Specification

## Purpose

What the viewer shows when nothing is targeted: a drill-down navigator of the project's OpenSpec changes and specs, with the change being worked on easy to find, and a way into each item and back.

## Requirements

### Requirement: Navigator when nothing is targeted
When the viewer has no target, it SHALL show the project navigator for the repo it follows. There is no other mode or picker.

#### Scenario: Palette with no target
- **WHEN** someone runs "OpenSpec viewer" from the palette beside a terminal in a repo that uses OpenSpec
- **THEN** the viewer shows the project navigator for that repo

#### Scenario: Nested openspec folder
- **WHEN** the repo keeps its OpenSpec folder at `packages/app/openspec` and the viewer opens with no target
- **THEN** the navigator lists that folder's changes and specs

### Requirement: Branch header
The navigator and the detail views SHALL show a header whose first line is the current branch followed by "compared to" and the base branch, and whose second line is the repo's folder name. When the current branch is the base, the first line SHALL show only the branch.

#### Scenario: Feature branch
- **WHEN** the repo is on `add-x` and the base is `main`
- **THEN** the first line reads `⑂ add-x compared to main`

#### Scenario: On the base branch
- **WHEN** the repo is on `main` and the base is `main`
- **THEN** the first line reads `⑂ main`

### Requirement: Linked worktree in the header
When the repo is a linked worktree, the header SHALL mark the branch with `⎇` instead of `⑂` and add `· linked worktree` after the folder name.

#### Scenario: Linked worktree
- **WHEN** the viewer follows a linked worktree in folder `app-feature` on branch `feature`
- **THEN** the header reads `⎇ feature compared to main` over `app-feature · linked worktree`

### Requirement: Changes first
The navigator SHALL list active changes first. When there are any, they SHALL sit in an accented card headed `CHANGES` with their count. With none, it SHALL show `CHANGES 0` and "No active changes."

#### Scenario: Two active changes
- **WHEN** the project has two active changes
- **THEN** the top of the list is an accented card headed `CHANGES 2` holding both

#### Scenario: No active changes
- **WHEN** the project has OpenSpec folders but no active change
- **THEN** the list starts with `CHANGES 0` and "No active changes."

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

### Requirement: Specs list
After the changes, the navigator SHALL list every capability that has a `specs/<capability>/spec.md` in the project's OpenSpec folders, under `SPECS` with their count, each with its requirement count.

#### Scenario: Spec with six requirements
- **WHEN** `openspec/specs/user-auth/spec.md` has six requirements
- **THEN** the specs list has a `user-auth` row showing `6 req`

### Requirement: Folded archive
After the specs, the navigator SHALL show archived changes under `ARCHIVED` with their count, folded by default. Clicking the heading SHALL unfold or fold the list. Each archived row SHALL show the change's name and its archive date, newest first.

#### Scenario: Unfolding the archive
- **WHEN** the project has three archived changes and someone clicks `▸ ARCHIVED 3`
- **THEN** the three changes are listed, newest first, each with its date

### Requirement: No OpenSpec folder
When the repo has no OpenSpec folder, the navigator SHALL say "No openspec/ folder in this repo." and list nothing else.

#### Scenario: Plain repo
- **WHEN** the viewer follows a repo with no `openspec` folder
- **THEN** the navigator shows "No openspec/ folder in this repo."

### Requirement: Drill in and back
Clicking a change row SHALL open the change view, and clicking a spec row SHALL open the spec view, both as the viewer shows them when opened from a link. While a change or file is shown, a `‹ Project` link above it SHALL return to the navigator.

#### Scenario: Open a change and come back
- **WHEN** someone clicks the `add-x` row, then `‹ Project`
- **THEN** the viewer shows the change `add-x` with its tabs, then the navigator again

#### Scenario: Opened from a link
- **WHEN** the viewer was opened by Cmd-clicking `openspec/changes/add-x/tasks.md`
- **THEN** `‹ Project` is shown above the change and leads to the navigator for that repo

### Requirement: No picker buttons in the header
The header SHALL NOT show a Changes button or a Reveal button.

#### Scenario: Change view header
- **WHEN** the viewer shows a change
- **THEN** its header has a Comments button and no Changes or Reveal button

### Requirement: Navigator stays live
The navigator SHALL follow changes to the files in the OpenSpec folders it shows, without being reopened, and SHALL NOT redraw when a reload finds nothing different.

#### Scenario: New change appears
- **WHEN** the navigator is shown and an agent creates `openspec/changes/add-y/proposal.md`
- **THEN** `add-y` appears in the changes card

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
