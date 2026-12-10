# openspec-discovery Specification

## Purpose

How the viewer works out which repo it is about, its branch, base and worktree, which OpenSpec folders belong to it, and which of their changes and specs this worktree has touched.

## Requirements

### Requirement: Repo root
The viewer SHALL take the repo as the top level of the git checkout that contains the folder it follows. When that folder is not in a git checkout, the folder itself SHALL be the repo.

#### Scenario: Folder deep in a checkout
- **WHEN** the viewer follows `/w/app/src/lib` and `/w/app` is the checkout's top level
- **THEN** the repo is `/w/app`

### Requirement: Branch and base
The branch SHALL be the checkout's current branch, or `(detached)` when it has none. The base SHALL be the branch the `origin` remote's HEAD points to, shown without its `origin/` prefix, or `main` when there is none.

#### Scenario: Remote HEAD
- **WHEN** `origin`'s HEAD points to `origin/develop`
- **THEN** the base is shown as `develop`

#### Scenario: No remote
- **WHEN** the repo has no `origin` remote
- **THEN** the base is `main`

#### Scenario: Detached HEAD
- **WHEN** the checkout is on no branch
- **THEN** the branch is `(detached)`

### Requirement: Linked worktree detection
The repo SHALL count as a linked worktree when it appears in the repo's worktree list and is not the first (main) entry. Bare and prunable entries SHALL be ignored.

#### Scenario: Second worktree
- **WHEN** the worktree list has `/w/app` then `/w/app-feature`, and the repo is `/w/app-feature`
- **THEN** the repo is a linked worktree

#### Scenario: Main worktree
- **WHEN** the repo is `/w/app`, the first entry
- **THEN** the repo is not a linked worktree

### Requirement: Finding OpenSpec folders
The viewer SHALL use every folder named `openspec` within four levels under the repo, outside `node_modules`, as one of the project's OpenSpec folders.

#### Scenario: Folder at the root and nested
- **WHEN** the repo has `openspec/` and `packages/app/openspec/`
- **THEN** both are OpenSpec folders of the project

### Requirement: Skip other checkouts and hidden folders
The viewer SHALL NOT use an OpenSpec folder that is inside another worktree nested under the repo, or that has a folder whose name starts with `.` between the repo and it.

#### Scenario: Nested worktree
- **WHEN** `/w/app/.claude/worktrees/x` is a worktree of the repo `/w/app` and has its own `openspec/`
- **THEN** that folder's changes and specs are not listed

#### Scenario: Hidden folder
- **WHEN** the repo has `.cache/copy/openspec/`
- **THEN** that folder is not used

### Requirement: Changes and specs of a folder
The changes of an OpenSpec folder SHALL be the folders in `changes/` and `changes/archive/`, by the existing change membership rules. Its specs SHALL be `specs/<capability>/spec.md`, and a spec's requirement count SHALL be the number of requirements in it across all sections.

#### Scenario: Requirement count across sections
- **WHEN** a spec has two requirements under one `## ` section and one under another
- **THEN** its requirement count is 3

### Requirement: Touched changes
A change SHALL count as `uncommitted` when any path under it is modified, added or untracked in the worktree, including the new path of a rename. It SHALL count as `on branch` when any path under it differs between the merge base with the base branch and the current commit.

#### Scenario: Untracked file
- **WHEN** `openspec/changes/add-x/proposal.md` is untracked
- **THEN** `add-x` counts as uncommitted

#### Scenario: Renamed into a change
- **WHEN** the worktree status shows `openspec/changes/old/a.md -> openspec/changes/add-x/a.md`
- **THEN** `add-x` counts as uncommitted

#### Scenario: Path outside any change
- **WHEN** only `openspec/specs/user-auth/spec.md` is modified
- **THEN** no change counts as uncommitted
