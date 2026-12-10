# Tasks

## 1. Stage vocabulary (`stage.js`)

- [x] 1.1 Create `mods/cellar-openspec-gui/stage.js` with `diskStage(changeDir, classified, tasksDoc)` returning `{ id, label, done, total }` for Drafting / Ready / Applying / Implemented / Archived, following the "Stage from files" requirement. Use `isArchived` from `parse.js`. Create `test/stage.test.mjs` covering every "Stage from files" scenario, including the task list without items. Verify `node test/stage.test.mjs` passes.
- [x] 1.2 Add `stageForSkill(name)` and `stageForPrompt(text)` to `stage.js`, following "Workflow to stage mapping": `/opsx:*` and `/openspec-*` slash forms, the general `openspec` skill mapping to nothing, and leading whitespace in prompts. Add a test for each mapping row and scenario. Verify the test passes.
- [x] 1.3 Add `liveStage(labels, changeName)` returning `{ stage, word }` or null, following "Live stage of the tab's agent" and "Live stage matches the change": known values only, `openspec.change` compared against the name without the date, a missing change label allowed. Add tests for each scenario. Verify the test passes.
- [x] 1.4 Add `node test/stage.test.mjs` to the README's Develop section. Verify all three test commands pass, run as written there.

## 2. Viewer header

- [ ] 2.1 In `main.js`, compute `diskStage` from the data `load()` already has and replace the `ARCHIVED` pill with a stage pill in the colours from design.md. Show it only for changes ("Only changes have a stage"). Run `herdr-app check ~/.config/herdr-app/mods/cellar-openspec-gui` and verify no errors. In Herdr, open this change and verify the pill reads DRAFTING or READY as its files warrant.
- [ ] 2.2 Show the live stage in the subtitle row: read `labels` for `agentTerminal()` from `terminals()`, pass them to `liveStage`, and render "<agent name> · <word>" with the `working` colour. Verify with `herdr-app check`. Then, in Herdr, run `hc label <agent-terminal> openspec.stage=apply` and `openspec.stage=` by hand and verify the text appears and disappears without reopening the viewer. Also try `openspec.change=some-other-change` and verify it hides.
- [ ] 2.3 Tick a box in `tasks.md` from outside the viewer and verify the pill moves from READY to APPLYING ("Stage follows edits"). Open a main spec file and verify no pill is shown.
- [x] 2.4 Update README's feature list and RECIPE.md's description of the header to cover the stage pill and live stage. Verify RECIPE.md still describes the header as the code now builds it.

## 3. Claude Code hook

- [x] 3.1 Create `hooks/openspec-stage.mjs`. It reads the hook JSON from stdin, exits 0 silently without `HC_TERMINAL_ID`, branches on `hook_event_name` (PreToolUse/Skill, UserPromptSubmit, Stop, SessionEnd) using `stage.js`, and runs `hc label` through `execFile` with a 2s timeout, ignoring errors. Verify by piping sample payloads with `HC_TERMINAL_ID` unset and confirming exit 0 with no output.
- [x] 3.2 Implement change detection: walk up from `cwd` to the OpenSpec root, take the first argument word that names `openspec/changes/<word>/` (not the archive), and otherwise remove `openspec.change`. Factor the word-picking into `stage.js` as a pure function taking the list of change names, and test it. Verify `node test/stage.test.mjs` passes.
- [x] 3.3 In a Herdr terminal, pipe a `PreToolUse` payload for `openspec-apply-change` with args `show-workflow-stage` into the script with `HC_TERMINAL_ID` set to a scratch terminal. Verify with `hc ls --json` that the labels are set. Pipe a `Stop` payload and verify both are gone. Then pipe a plain `UserPromptSubmit` and verify it clears them too.
- [x] 3.4 Add a "Live stage (optional)" section to the README with the `~/.claude/settings.json` hooks snippet (absolute path to the script, the four events, `Skill` matcher on PreToolUse), and say that `./cellar install` leaves Claude Code settings alone. Verify `./cellar install cellar-openspec-gui` changes no file under `~/.claude/`.

## 4. End to end

- [ ] 4.1 With the hook configured, open a change in the viewer beside Claude Code and run `/opsx:apply <change>`. Verify the header shows "<agent> · applying" while the turn runs, the pill tracks ticked tasks, and the live text disappears when the turn ends.

## Workflow follow-up

- Archive the change so `workflow-stage` and `stage-hook` move into `openspec/specs/`.
- Consider a follow-up that shows stages in the change picker list.
