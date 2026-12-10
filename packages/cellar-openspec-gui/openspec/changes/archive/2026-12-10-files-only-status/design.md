# Design

## Context

See proposal.md for why. Today:

- `stage.js` holds two vocabularies: `diskStage` (from files) and the live stage (`STAGES`, `STAGE_LABEL`, `CHANGE_LABEL`, `stageForSkill`, `stageForPrompt`, `slashCommand`, `pickChange`, `liveStage`). The hook `hooks/openspec-stage.mjs` imports the second.
- `main.js` reads terminal labels in two places: `liveAgentStage()` for the header's pulsing "Claude · applying" line, and `agentBadges()` for navigator rows. Both run on every render.
- `project.js` `touchedChanges()` returns `Map(changeDir → ["uncommitted", "on branch"])` from `git status --porcelain -uall` and `git diff --name-only <base>...HEAD`. The navigator turns each word into a pill, and `orderChanges` puts changes with any badge first.

The prototype (`worktree-prototype-openspec-changes`, `86d9458`, file `PROTOTYPE-changes-block.js`, function `variantA2`) shows the target rendering on real data.

## Goals / Non-Goals

**Goals:**
- Nothing in the viewer reads terminal labels or depends on an agent hook.
- Change rows match prototype A2.

**Non-Goals:**
- No change to the change view's tabs, the progress bar under the header, review comments, or which terminal comments go to (`agentTerminal()` stays).
- No change to how the repo, base branch or OpenSpec folders are found.
- The header keeps a pill; only the navigator rows switch to words.

## Decisions

**Delete the live stage, don't hide it.** Remove the code, the hook and its tests instead of putting them behind a setting. A setting would keep a second source of truth around that the user has decided against. Alternative considered: keep the hook for other mods to use. Nothing else reads the labels, so it goes.

**`stage.js` keeps only file-based stage.** It keeps `diskStage` and gains `rowWord(stage)`, a pure mapping to the row's text: `drafting → "Drafting"`, `ready → "Ready"`, `applying → "<done>/<total>"`, `applied → "Archive"`. The stage id stays `applied` and only its label becomes "Ready to archive". Renaming the id would touch colours, fingerprints and tests for no visible gain.

**One "changed here" set.** Replace `touchedChanges` with `changedHere(root, paths)`, returning a `Set` of change folders. It's fed the union of the same two git commands. A change is in it if either command lists a file under it. That covers modified, untracked and committed-on-this-branch, and on the base branch `<base>...HEAD` is empty, so only local edits count. Alternative considered: `git diff --name-only <base> -- <folder>` plus untracked files, as one comparison of the working tree with the base. That gives the same result for these cases, so the two commands that are already tested stay.

**Row layout.** A fixed 10px column before the name holds the dot, in `t.ansi2`, so names stay aligned whether or not a row has one. A row with a dot gets a tooltip, `Changed here, compared to <base>`, which explains the dot without a legend. On the right: `Drafting` in `t.dim`, `Ready` in `t.muted`, `n/m` in `t.muted` after a 36px, 4px-tall bar (`t.accent`), `Archive` in `t.ansi2`. Text is 2px under base size. `orderChanges` keeps its signature and is called with `(c) => changed.has(c.dir)`.

**Header pill.** `STAGE_COLORS` and the pill stay. Applied's pill reads `READY TO ARCHIVE` in `t.ansi2`. The subtitle row loses the live line and keeps only the path.

## Risks / Trade-offs

- [Someone added the hook to `~/.claude/settings.json`] → After the file is deleted, Claude Code reports a non-blocking hook error on every prompt. Mitigation: the README's install section says to remove those entries, and the release note says so too. The owner's own settings don't use the hook.
- [Less information on a row: an agent's activity is gone] → Accepted by design. The agent's pane is next to the viewer.
- [One dot hides whether work is committed] → Accepted. The tooltip says what it means, and the branch header already shows the branch compared to base.

## Migration Plan

Ship as one PR. Rollback is reverting it. Archiving this change removes `openspec/specs/stage-hook/` (all of its requirements are removed) and updates the Purpose of `openspec/specs/workflow-stage/spec.md` so it no longer mentions the agent.
