# Tasks

## 1. Discovery rules (`project.js`)

- [x] 1.1 Create `mods/cellar-openspec-gui/project.js` with `parseWorktrees`, `isLinkedWorktree`, `baseLabel` and `branchLine`, following "Branch and base", "Linked worktree detection" and "Branch header". Create `test/project.test.mjs` covering their scenarios, plus bare and prunable entries. Verify `node test/project.test.mjs` passes.
- [x] 1.2 Add `keepOpenspecDirs`, following "Finding OpenSpec folders" and "Skip other checkouts and hidden folders". Test a nested worktree, a hidden folder, the root itself and a folder whose name only starts like a worktree path. Verify the test passes.
- [x] 1.3 Add `statusPaths`, `touchedChanges`, `requirementCount`, `archiveDate` and `orderChanges`, following "Touched changes", "Changes and specs of a folder", "In-progress changes lead" and "Folded archive". Test renames, quoted paths, paths outside changes and the archive folder. Verify the test passes.
- [x] 1.4 Add `node test/project.test.mjs` to the README's Develop section. Verify all four test commands pass as written there.

## 2. Navigator in the viewer

- [x] 2.1 In `main.js`, replace `loadPicker`/`pickerRoot` with `this.project` loaded by `loadProject(start)` and kept live by `projectLoop`, following design.md. The project's start folder comes from `repoRoot` in follow mode, else the target's OpenSpec folder, else the tab's terminal folder. `load()` with no target does nothing but clear `data`. Cancel watches on close and on a repo change. Verify `herdr-app check` passes.
- [x] 2.2 Draw the branch header on every screen, and the navigator body with nothing targeted: changes card or `CHANGES 0`, specs, folded archive, and the no-folder message. Add per-render agent badges from `terminals()` and order in-progress changes first. Verify in Herdr in this repo (nested `openspec/`) that the navigator lists its specs and archived changes, and that this branch's new change shows `uncommitted` or `on branch`.
- [x] 2.3 Add the `‹ Project` bar above the detail view, and remove the Changes and Reveal buttons, the `OPENSPEC` kind pill and `picker()`. Verify in Herdr that clicking a change and a spec opens them, that `‹ Project` comes back, and that comments, task checkboxes and links behave as before.
  Clicking rows, `‹ Project` and the archive heading still needs a check by hand: automation can't click in the live window. The navigator, the badges, a change opened with the back bar, and the absence of the Changes and Reveal buttons were checked with `herdr-app shot`.
- [x] 2.4 Update README's Use section and RECIPE.md's header, picker and palette descriptions to cover the navigator. Verify RECIPE.md no longer mentions the picker, Changes or Reveal.

## 3. End to end

- [x] 3.1 Run `herdr-app check`, `herdr-app status` and every test command from the README. Set `openspec.stage=apply` and `openspec.change=add-project-navigator` on a terminal in the worktree with `hc label` and verify the row shows the agent badge and moves to the top. Remove the labels and verify the badge goes. Verify with `herdr-app shot`.

## Workflow follow-up

- Archive the change so `project-navigator` and `openspec-discovery` move into `openspec/specs/` and `workflow-stage` is updated.
- Later: make the side panel follow the agent's worktree rather than the tab's terminal folder.
