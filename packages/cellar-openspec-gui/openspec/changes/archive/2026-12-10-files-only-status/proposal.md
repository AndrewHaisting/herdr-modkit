# Proposal

## Why

A change row in the navigator can carry `uncommitted`, `on branch`, `Claude: applying` and `APPLYING` at once: four pills of the same style about three unrelated things, with "applying" meaning two different things. It's hard to read. The live agent stage is also the only thing in the viewer that doesn't come from the files on disk, and it needs an optional Claude Code hook to work at all. The viewer should reflect the files on disk and nothing more.

A prototype on branch `worktree-prototype-openspec-changes` (commit `86d9458`) compared five designs for the changes card. Design A2 won: one stage word per row, and a single green dot for "this change differs from main here".

## What Changes

- **BREAKING** Remove the live agent stage: the "Claude · applying" line in a change's header, the `<Agent>: <word>` badges in the navigator, and the `openspec.stage` / `openspec.change` terminal labels they read.
- **BREAKING** Remove the Claude Code hook `hooks/openspec-stage.mjs` and the README's "Live stage" setup section. Anyone who added the hook to `~/.claude/settings.json` needs to remove those entries.
- Replace the `uncommitted` and `on branch` badges with one green dot before the change's name, shown when any file under the change differs from the base branch in this checkout (modified, untracked, or committed on this branch). No dot when the change matches the base. No legend.
- Replace a row's stage pill with one short stage word on the right: `Drafting`, `Ready`, `<done>/<total>` with a small progress bar, or `Archive` when every task is done.
- Rename the Applied stage to Ready to archive, so the header pill reads `READY TO ARCHIVE` and tells the reader what's next.
- Changes with the green dot are listed first, in place of "in progress" changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `workflow-stage`: Applied becomes Ready to archive; navigator rows show a short stage word, Drafting included; the three live-stage requirements are removed.
- `project-navigator`: change rows show the green dot and the stage word instead of badges and a pill; the dot decides which changes lead; the in-progress badges requirement is removed.
- `stage-hook`: every requirement is removed, and the capability goes with the hook.

## Impact

- `mods/cellar-openspec-gui/main.js`: header and navigator rendering, agent badge and live stage code removed.
- `mods/cellar-openspec-gui/stage.js`: live-stage vocabulary removed (`STAGES`, labels, `liveStage`, skill and prompt parsing); `diskStage` keeps working, with the Applied label renamed.
- `mods/cellar-openspec-gui/project.js`: in-progress marks collapse to one "differs from base" set.
- `hooks/openspec-stage.mjs`: deleted.
- `test/stage.test.mjs`, `test/project.test.mjs`: updated for the removals and the new mark.
- `README.md`, `RECIPE.md`: live stage and badges removed, rows described as A2.
- `openspec/specs/stage-hook/`: removed when this change is archived.
