# Design

## Context

- `load()` in `main.js` already reads every Markdown file of the change and runs `classifyChange` and `parseTasks`. `watchLoop` re-runs it whenever the folder changes. The header already shows an `ARCHIVED` pill and a task progress bar.
- `agentTerminal()` already picks the terminal that review comments go to: the opening terminal while it's live, otherwise the tab's first agent.
- `terminals()` is live and includes each terminal's `labels` (`herdr.d.ts`). Mods re-render when it changes.
- `hc label <t> k=v` sets a label, and `k=` removes one. Claude Code running in a Herdr terminal has `HC_TERMINAL_ID` set.
- When the agent invokes a skill, Claude Code fires `PreToolUse` for the `Skill` tool with `tool_input.skill` and `tool_input.args`. When the user types `/skill-name`, the skill goes straight into context without a `Skill` tool call. Only `UserPromptSubmit` sees that case.

## Goals / Non-Goals

**Goals:**
- Work out both stages with pure functions, testable in Node like `parse.js`.
- One module of stage vocabulary, used by both the mod and the hook so they can't drift apart.

**Non-Goals:**
- Stages in the change picker list. That could come later, reusing the same function.
- Hooks for agents other than Claude Code.
- Running the `openspec` CLI from the mod.

## Decisions

**Stage from files is computed from what `load()` already has, not from `openspec status --json`.**
The data is already in memory and already refreshes with the watch. Calling the CLI would add a dependency on `openspec` being on the GUI app's `PATH`, plus a subprocess on every file change, and it only reports which files exist, which is all we need anyway. The trade-off: a project on a custom schema with different artifacts would get stages based on spec-driven artifacts. That's acceptable, since the viewer's tabs already assume spec-driven.

**Labels, not shared state or a file, carry the live stage.**
Labels belong to the terminal, so they disappear when it ends. They're visible to every mod and to `hc ls`, and they need no new plumbing. Alternatives were a state file that the mod watches, which leaves stale entries when a terminal dies, and `setShared`, which a shell hook can't reach.

**New `stage.js` in the mod folder, imported by the hook through a relative path.**
It holds `diskStage(changeDir, classified, tasksDoc)`, `liveStage(labels, changeName)` and `stageForSkill(name)` / `stageForPrompt(text)`, plus the stage words (`apply` → "applying"). The hook at `hooks/openspec-stage.mjs` imports `../mods/cellar-openspec-gui/stage.js`. It runs from the repo checkout, so the import works whether the mod was linked or copied. A separate hook copy of the mapping would drift.

**One hook script, three events.**
The script reads the hook JSON on stdin and branches on `hook_event_name`:
- `PreToolUse` with matcher `Skill`: map `tool_input.skill`.
- `UserPromptSubmit`: map the leading slash command of `prompt`.
- `Stop` and `SessionEnd`: remove both labels.

The script always exits 0 with no stdout, so it never blocks or adds context to the turn. It runs `hc` through `execFile` with a short timeout and ignores failures.

**Clear at `Stop`, not when the skill finishes.**
Nothing fires when a skill finishes, and a turn is how long the workflow is actually running. Between turns, the stage from files ("Applying 7/12") still says where the change is.

**Change label from a word in the arguments that names a real change folder.**
Skill arguments are free text. Checking each word against `openspec/changes/<word>/` avoids treating "add dark mode" as a change name. The OpenSpec root is found by walking up from the hook's `cwd` to the first folder containing `openspec/`. When nothing matches, `openspec.change` is removed so a stale value can't pin the live stage to the wrong change.

**Header layout.**
For a change, the stage pill takes the place of the `OPENSPEC` kind pill, left of the title, and the old `ARCHIVED` pill goes. (In testing, a second pill beside the title squeezed the change name away in a half-width pane.) Colours: Drafting muted, Ready accent, Applying accent, Implemented green, Archived muted. The live stage sits in the subtitle row as "<agent> · applying", in the `working` theme colour, with a pulsing dot. Applying already shows its count in the progress bar, so the pill says just "APPLYING".

## Risks / Trade-offs

- [A turn that is interrupted (Esc) may not fire `Stop`, which leaves the label set] → `UserPromptSubmit` removes both labels when the prompt isn't an OpenSpec command (spec: "Clear on a new prompt"), so a stale label lasts until the next prompt at most.
- [Claude Code changes the `Skill` tool's input shape] → `stageForSkill` gets nothing and no label is set. The stage from files still works. Tests cover the mapping, not the payload.
- [`hc` is slow or missing] → Short timeout and errors ignored. The hook never delays the agent by more than the timeout.
- [Projects on a non-spec-driven schema] → Stage from files may read Drafting forever. Acceptable given the viewer's existing assumptions.

## Migration Plan

None needed. Existing users get the stage pill on update. The live stage appears once they add the hook settings from the README. Removing those settings turns it off.
