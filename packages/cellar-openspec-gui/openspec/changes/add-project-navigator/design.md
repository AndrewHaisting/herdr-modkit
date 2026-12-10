# Design

## Context

- `main.js` has one model: `this.target` (a change or a file, or null) and `this.data`, filled by `load()`. With no target, `load()` calls `loadPicker()`, which lists `<pickerRoot>/openspec/changes` only. `watchLoop` watches the target's folder, or `<pickerRoot>/openspec/changes` for the picker.
- In side panel mode (`follow`), `followFocus()` works out `repoRoot` from the focused tab's terminal folder and reopens what was last shown there. Otherwise the viewer belongs to one tab and starts from its props or saved target.
- The prototype on `prototype/v0-navigation` (uncommitted) proved the design and the data rules in `prototype-v0/data.js`, but loaded the navigator beside the old picker, drew it from plain objects outside the viewer, and had no tests. See `prototype-v0/HANDOFF.md`.
- `stage.js` already has `diskStage` and `liveStage`. `parse.js` has `changeDirOf`, `isArchived`, `classifyChange`, `parseTasks` and `parseSpec`.

## Goals / Non-Goals

**Goals:**
- The navigator replaces the picker inside the viewer's own model and methods: no parallel loader, no prototype modules.
- Every data rule that isn't a subprocess call is a pure function in a module node can test.

**Non-Goals:**
- Following the agent's worktree in side panel mode. The panel follows the focused tab's terminal folder, as today. A tab whose agent works in `.claude/worktrees/x` shows the main checkout. Worth a later change.
- Several viewer windows, or worktree switching.
- Persisting the archive's folded state.

## Decisions

**Two pieces of state: the project and the target.**
`this.project` describes the repo (root, folder, branch, base, linked, OpenSpec folders, active and archived changes, specs, fingerprint). `this.target` / `this.data` stay as they are for the change or file being shown. The navigator is what renders when `target` is null, so `loadPicker`, `pickerRoot` and `picker()` go. The project is loaded whenever the repo the viewer is about changes, whether or not a target is open, because the branch header is always shown and `‹ Project` should land on a list that's already there.
Alternative: load the project only on `‹ Project`. That leaves the header without a branch while a change is open, and adds a wait on every return.

**Which repo the viewer is about.**
In follow mode, `repoRoot` from `followFocus()`, as today. Otherwise, the folder holding the target's `openspec/` (`openspecRootOf`), else the tab's terminal folder. `loadProject` then runs `git rev-parse --show-toplevel` from that folder, so a nested `packages/app/openspec` resolves to the repo root. A new start folder inside the loaded root doesn't trigger a reload.

**New pure module `project.js`.**
It holds:
- `parseWorktrees(porcelain)` → `[{path, branch, main}]`, skipping bare and prunable entries.
- `isLinkedWorktree(root, worktrees)`.
- `baseLabel(ref)`: `origin/main` → `main`.
- `branchLine({branch, base})`: the header's comparison text, or just the branch on the base.
- `keepOpenspecDirs(root, found, worktreePaths)`: drops folders in nested worktrees or under hidden folders, sorted shallowest first.
- `statusPaths(porcelain)`: paths from `git status --porcelain`, taking the new side of renames and unquoting.
- `touchedChanges(root, {uncommitted, onBranch})` → `Map(changeDir → ["uncommitted", "on branch"])`, via `changeDirOf`.
- `requirementCount(specDoc)`, `archiveDate(dir)` and `orderChanges(active, inProgress)`.

`main.js` keeps the `exec`/`readTextFile` calls in a `loadProject(start)` method and feeds their output to these. Putting them in `parse.js` was the other option, but that module is about reading OpenSpec documents. Git and folder discovery are a separate concern with their own tests.

**Agent badges at render time.**
Labels change without file events, so `agentBadges()` runs on each render. It makes one pass over `terminals()` (those whose `cwd` is inside the repo with a known `liveStage`) to build a `Map(change name → "Claude: applying")`. That's linear in terminals and cheap. Ordering uses file badges plus agent badges, so a change jumps to the top as soon as its agent starts.

**Live navigator.**
`projectLoop(gen)` watches every OpenSpec folder with `watchFolder`, reloads on the first event, compares `fingerprint` (branch, touched paths, changes with stage and task counts, specs with requirement counts) and notifies only on a difference. A `projectGen` counter cancels the loop when the repo changes. `close()` cancels the watches. The target's own `watchLoop` is unchanged.

**Layout.**
`render()` draws `branchHeader()`, then either a `‹ Project` bar followed by the existing `header()`, body and review bars, or the navigator body. Rows reuse the existing `pill()` and stage colours. The header's Changes and Reveal buttons go. The `OPENSPEC` kind pill was only for the picker, so it goes too.

## Risks / Trade-offs

- [`find -maxdepth 4` misses a deeper `openspec/`] → Four covers `packages/<name>/openspec` with room to spare. Deeper layouts can raise it later.
- [Big repos make `find` slow] → It runs once per repo change and per OpenSpec file event, not per render, and skips `node_modules`.
- [Reading every active change's files on each event] → Only active changes are read. Archived ones aren't. Active changes are few.
- [`origin/HEAD` is unset in some clones] → Fall back to `main`. If there's no `main` either, `git diff main...HEAD` fails and no change gets `on branch`, which is harmless.

## Migration Plan

None. The picker is replaced on update. Saved targets are unchanged.
