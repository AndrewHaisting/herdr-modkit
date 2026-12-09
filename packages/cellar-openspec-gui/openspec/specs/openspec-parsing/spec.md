# openspec-parsing Specification

## Purpose

Reads OpenSpec content from disk: which change a path belongs to, which files of a change are which artifacts, and the structure of specs and task lists, so the viewer can show them.

## Requirements

### Requirement: Change membership
The viewer SHALL treat a path as part of a change when it is the folder `openspec/changes/<name>` or `openspec/changes/archive/<name>`, or anything inside one. The change is that folder. The `openspec/changes/archive` folder itself SHALL NOT be treated as a change.

#### Scenario: File inside an active change
- **WHEN** the path is `/r/openspec/changes/add-x/specs/a/spec.md`
- **THEN** the path belongs to the change `/r/openspec/changes/add-x`

#### Scenario: File inside an archived change
- **WHEN** the path is `/r/openspec/changes/archive/2026-01-01-add-x/tasks.md`
- **THEN** the path belongs to the change `/r/openspec/changes/archive/2026-01-01-add-x`

#### Scenario: The archive folder itself
- **WHEN** the path is `/r/openspec/changes/archive`
- **THEN** the path belongs to no change

#### Scenario: Path outside OpenSpec changes
- **WHEN** the path is `/r/README.md` or `/r/openspec/specs/a/spec.md`
- **THEN** the path belongs to no change

### Requirement: Change names and archived state
The viewer SHALL name a change by its folder name, without the leading `YYYY-MM-DD-` date that archiving adds. A change SHALL count as archived when its folder is inside `openspec/changes/archive/`.

#### Scenario: Archived change name drops its date
- **WHEN** the change folder is `/r/openspec/changes/archive/2026-01-01-add-x`
- **THEN** its name is `add-x` and it is archived

#### Scenario: Active change keeps its name
- **WHEN** the change folder is `/r/openspec/changes/add-x`
- **THEN** its name is `add-x` and it is not archived

### Requirement: Change artifacts
The viewer SHALL sort a change's Markdown files by their path inside the change. `proposal.md`, `design.md` and `tasks.md` at the top are those artifacts. `specs/<capability-path>/spec.md` is a delta spec for that capability path, which may have several segments. Every other Markdown file is an other file.

#### Scenario: Standard artifacts
- **WHEN** a change holds `proposal.md`, `design.md`, `tasks.md` and `specs/user-auth/spec.md`
- **THEN** each is shown as its artifact, and the delta spec's capability is `user-auth`

#### Scenario: Nested capability path
- **WHEN** a change holds `specs/identity/user-auth/spec.md`
- **THEN** it is a delta spec for the capability `identity/user-auth`

#### Scenario: Other Markdown files
- **WHEN** a change holds `notes.md` or `specs/user-auth/notes.md`
- **THEN** each is an other file, labelled by its path inside the change

#### Scenario: Ordering
- **WHEN** a change holds several delta specs and several other files
- **THEN** delta specs are ordered by capability path and other files by their path inside the change

### Requirement: Spec detection
The viewer SHALL treat a Markdown file as a spec when it has at least one line starting with `### Requirement:`.

#### Scenario: File with a requirement
- **WHEN** a Markdown file has a line `### Requirement: One`
- **THEN** it is treated as a spec

#### Scenario: File without requirements
- **WHEN** a Markdown file has no `### Requirement:` line
- **THEN** it is treated as plain Markdown

### Requirement: Spec structure
The viewer SHALL split a spec into a title, sections, requirements and scenarios. The first `# ` heading before any section is the title. Each `## ` heading starts a section. A `### Requirement:` heading starts a requirement in the current section. A `#### Scenario:` heading starts a scenario in the current requirement.

#### Scenario: Requirements and scenarios
- **WHEN** a section holds `### Requirement: One` followed by `#### Scenario: First` and `#### Scenario: Second`
- **THEN** the section has requirement `One` with scenarios `First` and `Second`, and the text between each heading and the next is that item's body

#### Scenario: Text before any heading
- **WHEN** a spec has text after its title and before its first `## ` heading
- **THEN** that text is kept as the intro of an untitled first section

#### Scenario: Requirement outside any section
- **WHEN** a `### Requirement:` heading comes before any `## ` heading
- **THEN** it is placed in an untitled section

#### Scenario: Scenario heading outside a requirement
- **WHEN** a `#### Scenario:` heading appears in a section before any requirement
- **THEN** it is kept as text in that section's intro

### Requirement: Delta operations
The viewer SHALL mark a section as an operation when its heading is `## ADDED Requirements`, `## MODIFIED Requirements`, `## REMOVED Requirements` or `## RENAMED Requirements`, in any letter case. Other sections have no operation. The viewer SHALL count a spec's requirements per operation.

#### Scenario: Operation sections
- **WHEN** a spec has the sections `## Purpose`, `## ADDED Requirements` and `## removed requirements`
- **THEN** their operations are none, ADDED and REMOVED

#### Scenario: Requirement counts
- **WHEN** a spec has one requirement under ADDED and one under REMOVED
- **THEN** the counts are 1 ADDED and 1 REMOVED, and no other operation is counted

### Requirement: Task list structure
The viewer SHALL read `tasks.md` as groups of checkbox items. Each `## ` heading starts a group. A line starting `- [ ]` or `* [ ]`, after any indent, is an item. It counts as done when the box holds `x` or `X`. Each two spaces of indent, with a tab counted as two spaces, is one level of nesting.

#### Scenario: Groups, items and progress
- **WHEN** `tasks.md` has group `1. Setup` with items `[x] 1.1` and `[ ] 1.2`, and group `2. Ship` with item `[ ] 2.1`
- **THEN** there are two groups, three items in total and one done

#### Scenario: Nested item
- **WHEN** an item line is indented by two spaces
- **THEN** that item is one level deep

#### Scenario: Items before any group
- **WHEN** checkbox items appear before the first `## ` heading
- **THEN** they are placed in an untitled group

#### Scenario: Notes and intro
- **WHEN** a non-item line follows a group's heading, and other text comes before the first group
- **THEN** the line becomes part of that group's notes, and the earlier text becomes the task list's intro

#### Scenario: Line that is not a checkbox
- **WHEN** a line is a plain bullet without a box, or its box holds anything other than a space, `x` or `X`
- **THEN** it is not an item and is not counted
