# Tasks

## 1. Remove the live agent stage

- [x] 1.1 Delete `hooks/openspec-stage.mjs`, and from `stage.js` remove `STAGES`, `STAGE_LABEL`, `CHANGE_LABEL`, `stageForSkill`, `slashCommand`, `stageForPrompt`, `pickChange` and `liveStage`. Verify `grep -rn "liveStage\|STAGE_LABEL\|CHANGE_LABEL\|openspec-stage" packages/cellar-openspec-gui --exclude-dir=openspec` finds nothing.
- [x] 1.2 In `main.js`, remove `agentBadges()`, `liveAgentStage()`, the header's live line and the `liveStage` / `CHANGE_LABEL` imports, keeping `agentTerminal()` for review comments. Verify `herdr-app check` passes on the mod, and opening a change shows only the path under the title.
- [x] 1.3 In `test/stage.test.mjs`, drop the tests for the removed functions. Verify `node test/stage.test.mjs` prints `stage tests passed`.
- [x] 1.4 Remove the README's "Live stage (optional)" section and the agent mentions in its feature list and Use section, and add a line telling anyone who added the hook to remove its `openspec-stage.mjs` entries from `~/.claude/settings.json`. In `RECIPE.md`, remove the live stage paragraph, the hook file entry and the agent badge text. Verify neither file mentions `openspec.stage`, `openspec-stage.mjs` or "Claude · applying", except the README's removal note.

## 2. Stage words

- [x] 2.1 In `diskStage`, label `applied` "Ready to archive", and add `rowWord(stage)` mapping drafting / ready / applying / applied to `Drafting` / `Ready` / `<done>/<total>` / `Archive`. Cover both in `test/stage.test.mjs`, including the `All tasks done` and `Task list without items` scenarios. Verify `node test/stage.test.mjs` passes.
- [x] 2.2 Update the README feature line and the `RECIPE.md` stage pill paragraph to say Ready to archive in place of Applied. Verify by reading both.

## 3. Changed-here dot and A2 rows

- [x] 3.1 Replace `touchedChanges` in `project.js` with `changedHere(root, paths)`, returning a `Set` of change folders. Update `test/project.test.mjs` for uncommitted, committed-on-branch, both, renamed, and paths outside any change. Verify `node test/project.test.mjs` passes.
- [x] 3.2 In `loadProject`, build `changed` from the union of the status and diff paths, store it on each active change as `changed: boolean` (drop `why`), and include it in the fingerprint. Verify the navigator doesn't redraw when a reload finds nothing different (no flicker with the pane open while the agent idles).
- [x] 3.3 Render rows as in design.md: a fixed dot column, the name, then `rowWord` on the right with the small bar for Applying. Remove `BADGE_COLORS` and badge pills, and order with `orderChanges(p.active, (c) => c.changed)`. Verify `herdr-app check` passes, and `herdr-app shot` on a repo with uncommitted, committed-on-branch and untouched changes shows dots only on the first two, and no legend or agent text.
- [x] 3.4 Update the README Use section and the `RECIPE.md` changes-card and badges paragraphs to describe the green dot and stage words. Verify by reading both against the project-navigator delta spec.

## 4. Integration

- [ ] 4.1 With the mod linked from this worktree, check the navigator against prototype A2 (`git show 86d9458:packages/cellar-openspec-gui/mods/cellar-openspec-gui/PROTOTYPE-changes-block.js`, `variantA2`) on real data: tick a task and see `n/m` update, commit a change's files to the base branch and see its dot go. Re-link the mod from `main` afterwards.
- [x] 4.2 Run `herdr-app check` on the mod, then `node test/parse.test.mjs`, `node test/stage.test.mjs`, `node test/link-patterns.test.mjs` and `node test/project.test.mjs`. Verify all pass.

## Workflow follow-up

- Archive this change as the PR's last commit once the human agrees it's done.
- On archive, delete `openspec/specs/stage-hook/` (left empty), and rewrite the Purpose of `openspec/specs/workflow-stage/spec.md` so it no longer mentions the agent's live workflow.
- The prototype stays on branch `worktree-prototype-openspec-changes` (`86d9458`) as the record of the variants compared.
