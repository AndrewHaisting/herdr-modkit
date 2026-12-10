# Proposal

## Why

With nothing targeted, the viewer shows a flat picker of change names. It doesn't say which branch you're on, which changes are being worked on, where each one stands, or what specs the project has. It also only looks at `<repo>/openspec/changes`, so in a repo that keeps `openspec/` deeper, like this one (`packages/cellar-openspec-gui/openspec`), it finds nothing. A prototype of three navigation designs settled on a drill-down navigator of the project (`prototype-v0/HANDOFF.md`, variant A). This change builds it for real.

## What Changes

- With nothing targeted, the viewer shows a **project navigator**: a header with the branch and the base it's compared to, then the active changes, the specs and the folded archive.
- **Changes come first** and stand out in an accented card with a count. Changes in progress in this worktree lead the list, with badges that say why: `uncommitted`, `on branch`, or `<Agent>: <word>` from the live stage labels. Each row shows the change's stage pill.
- **Specs** are listed with their requirement counts. **Archived** changes sit in a section that is folded by default and show their archive date.
- Clicking a change or a spec opens the existing change view or spec view, with a `‹ Project` link above it that goes back to the navigator.
- OpenSpec folders are **found anywhere in the repo** up to four levels deep, not only at the root. Folders that belong to another worktree nested in the repo, or sit under a hidden folder, are skipped.
- The navigator stays live: it watches every OpenSpec folder it shows and redraws when what it shows changes.
- **Removed:** the old change picker, the header's **Changes** button (the navigator and `‹ Project` replace both), and the header's **Reveal** (Show in Finder) button.
- Not in scope: the side panel following the agent's worktree instead of the tab's terminal folder (already the case today, noted in design.md), several viewer windows, and switching between worktrees.

## Capabilities

### New Capabilities
- `project-navigator`: what the viewer shows when nothing is targeted: the branch header, the order and look of changes, specs and archive, the in-progress badges, drilling in and coming back, and staying live.
- `openspec-discovery`: how the viewer finds the repo, its branch and base, whether it's a linked worktree, which OpenSpec folders belong to it, and which changes and specs this worktree has touched.

### Modified Capabilities
- `workflow-stage`: "Only changes have a stage" named the change picker as showing no stage. The navigator shows each change's stage on its row.

## Impact

- `mods/cellar-openspec-gui/main.js`: the picker and its loader are replaced by the navigator. The header loses the Changes and Reveal buttons. A back link sits above the detail view.
- New `mods/cellar-openspec-gui/project.js`: pure rules for discovery (worktree list parsing, folder filtering, base branch display, touched paths to change folders), tested with node.
- New `test/project.test.mjs`. README and RECIPE.md describe the navigator in place of the picker.
- `prototype-v0/` and the prototype wiring in `main.js` are not carried over. They stay uncommitted on the `prototype/v0-navigation` branch.
- No new dependencies. Uses `git` and `find`, as the viewer does today.
