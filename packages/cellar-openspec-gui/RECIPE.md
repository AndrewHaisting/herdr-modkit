# OpenSpec Viewer

Cmd-click an OpenSpec change or spec in an agent's output and it opens rendered in a pane beside that terminal: proposal, design, delta specs and tasks as tabs, with a task progress bar. Select text to leave review comments, then send them all to the agent in one message.

## What you see

A mod pane, usually split to the right of the terminal that was clicked. Everything uses `theme()` colors, so it follows light and dark themes. Base text size is `settings().ui_font_size` (13 by default).

- **Branch header**, on every screen (`t.chrome`, 1px `t.border` bottom border, 18px side padding, 8px vertical): first line `⑂ <branch> compared to <base>`: the mark in `t.accent`, the branch semibold, `compared to` in `t.dim`, the base semibold in `t.muted`. On the base branch itself, just `⑂ <branch>`. A linked worktree gets `⎇` instead of `⑂`. Second line, 2px smaller in `t.dim`: the repo folder name, plus ` · linked worktree` for one. Branch is `git branch --show-current` or `(detached)`. Base is `git symbolic-ref --short refs/remotes/origin/HEAD` without `origin/`, else `main`.
- **Navigator** (no target), in a scroll area with 14px side padding:
  - **Changes** first. With active changes: a card with a 1px `t.accent` border, `t.raised` background and 10px corners, headed `CHANGES` (bold) and the count in `t.accent`. Each row is the change name (medium, truncated), then its badges, then its stage pill. Changes in progress come first, otherwise by folder name. With none: `CHANGES 0` as a plain label and "No active changes." in `t.dim`.
  - Badges, as pills: `uncommitted` (`t.ansi3`) when a file under the change is modified or untracked; `on branch` (`t.ansi4`) when a file under it differs between `<base>...HEAD`; `<Agent>: <word>` (`t.working`), such as `Claude: applying`, when a terminal whose `cwd` is in the repo has an `openspec.change` label naming the change and a known `openspec.stage`. Agent badges are worked out on every render, since labels change without file events.
  - **Specs**: `SPECS` and the count as a label (bold `t.muted`, count `t.dim`), then one row per `specs/<capability>/spec.md` with `N req` on the right in `t.dim`.
  - **Archived**: `▸ ARCHIVED N`, folded when the repo is loaded; click to unfold (`▾`). Rows are newest first, with the archive date on the right in `t.dim`.
  - With no OpenSpec folder: "No openspec/ folder in this repo." Rows are 7px-rounded with `t.hover` on hover. Clicking a change or spec row opens it.
- **‹ Project** bar, above a change or file (`t.chrome`, `t.accent` text, 1.5px smaller): back to the navigator.
- **Header** of a change or file (`t.chrome` background, 1px `t.border` bottom border, 18px side padding):
  - A small pill on the left reading `SPEC` (a main spec file) or `MARKDOWN`, tinted `t.accent` at 15% alpha with `t.accent` text, bold, 3px smaller than base. For a change, the stage pill (below) takes its place.
  - The change name with the date prefix removed (e.g. `add-net-worth-page`), or the file name. Semibold, 2px larger than base, truncated.
  - For a change, a stage pill on the left, in place of the kind pill (a narrow pane has no room for two pills, the title and the buttons), from `diskStage` in `stage.js`: `ARCHIVED` under `changes/archive/`; otherwise Drafting, with no pill, until there's a proposal, a delta spec and `tasks.md`; then `READY TO APPLY` (no task done, or no tasks), `APPLYING` (some done) or `APPLIED` (all done). Colours: Archived `t.muted`, Ready to apply and Applying `t.accent`, Applied `t.ansi2`. Same pill style as the kind pill. Single files get no stage pill.
  - A button on the right, 26px tall with 7px corners, `t.raised` background, `t.border` border: **Comments N** (disabled at 0).
  - Under the title, the path relative to the repo (`openspec/changes/...`) in `t.dim`, 2px smaller. For a change, the **live stage** sits on the right of that row in `t.working`: a 6px dot pulsing its opacity (`loop("opacity", {from: 0.25, to: 1, period: 1600})`), then `<agent> · <word>`, such as `Claude · applying`. The agent is the review terminal (`agentTerminal()`), named by the first word of its `program.name`. The stage comes from that terminal's `labels` in `terminals()` via `liveStage`: `openspec.stage` must be a known stage (`explore`, `propose`, `apply`, `archive`, `sync`, `update`, `verify`), and when `openspec.change` is set it must equal the change name without its date. `terminals()` is live, so the text appears and disappears as the labels change.
  - For a change with tasks: a 6px rounded progress track (`t.raised`) filled `t.accent`, or `t.ansi2` (green) once every task is done, with `done/total tasks` to its right.
  - Tabs: `Proposal`, `Design`, `Specs N`, `Tasks done/total`, then any other `.md` files in the change by relative name. Only artifacts that exist get a tab. The selected tab has a 2px `t.accent` bottom border and `t.foreground` text; the others are `t.muted`.
- **Body**: a vertical scroll area (`t.surface`), 18px side padding, 12px gap between blocks.
  - Proposal, Design, other files and plain Markdown files render with `TextView.markdown`.
  - **Specs**: when the change has several capabilities, a row of rounded chips (`All capabilities`, then each capability) filters them. Each capability starts with its name (bold, 3px larger) and count pills such as `3 MODIFIED` and `1 ADDED`. Op colors: ADDED `t.ansi2`, MODIFIED `t.ansi3`, REMOVED `t.ansi1`, RENAMED `t.ansi4`; pills use the color at 15% alpha behind text in that color. Each `## <OP> Requirements` section gets a small header with a 3×14px colored bar. Each requirement is a card (`t.background`, 1px `t.border`, 10px corners) with a 4px colored stripe down its left edge, an op pill, the requirement name (semibold; struck through and muted when REMOVED), a `N scenarios ▾` toggle on the right, then the requirement's Markdown. Scenarios are nested cards (`t.raised`, 8px corners) headed `▾ SCENARIO <name>`, with their WHEN/THEN Markdown below.
  - **Tasks**: one card per `## ` group. Its header shows the group title, a 60×4px mini progress bar and `done/all` (green once complete). Each `- [ ]` / `- [x]` item is a row with a 16px checkbox (green fill and `✓` when done) and the item text as Markdown, muted when done. Nested items are indented 20px per level. Text between items shows as muted Markdown notes at the bottom of the group.
- **Composer** (bottom; shown while a selection is pending): a quoted line of the selection in italics with its location on the right, a 2–6 row auto-growing textarea, and **Cancel** / **Add comment** (primary: `t.solid` / `t.solid_foreground`).
- **Comments drawer** (bottom, at most 320px tall): `Review comments · N` with **Clear**, **Copy** and **Send to <agent> (<terminal>)**. Each comment card shows its location (dim), the quote (italic, muted) and the note.

## How it behaves

- **Cmd-click** (Ctrl-click off macOS) on a terminal link that matches either `link_handlers` rule (a Markdown file under `openspec/changes/` or `openspec/specs/`, or an `openspec/changes/<name>` folder) runs `link.js`. If the clicked terminal's tab already has an `cellar-openspec-gui` pane, the handler writes `{path, change, terminal, tab, nonce}` to `shared("cellar-openspec-gui.request")` and runs `cellar-openspec-gui.open`. That viewer's `nextCommand()` loop takes the request when its `tab` matches and switches to the new file. Otherwise the handler runs `pane.split {direction: "right", pane, mod: "cellar-openspec-gui", props: target}`, or `tab.new {mod, props}` when the terminal has no pane.
- A path inside `openspec/changes/<name>/` (archived too) opens the whole change, on the tab for the file that was clicked; a spec file also selects its capability chip. A main spec opens alone. A file with `### Requirement:` headings, such as a main spec, gets the spec cards.
- **Live**: the view watches the change folder (or the file's folder) with `watchFolder` and reloads when something changes. It redraws only when the content differs, so it follows an agent as it writes.
- **Project**: the viewer loads its repo whenever the repo it's about changes, target or not: in side panel mode the focused tab's repo; otherwise the repo of the open target, else the one already shown, else the tab's terminal folder. It takes `git rev-parse --show-toplevel`, then finds OpenSpec folders with `find <root> -maxdepth 4 -type d -name openspec -not -path '*/node_modules/*'`, dropping any inside another worktree nested under the root (from `git worktree list --porcelain`) or under a folder starting with `.`. Each folder's changes are the folders in `changes/` and `changes/archive/`; active ones are read for their stage, archived ones aren't. In-progress paths come from `git status --porcelain -uall -- <folder>` (new side of renames) and `git diff --name-only <base>...HEAD -- <folder>`. It watches every OpenSpec folder and redraws only when a fingerprint of what's shown changes.
- **Tasks**: clicking a checkbox flips `[ ]` ↔ `[x]` on that line of `tasks.md` with `writeTextFile(path, next, expected)`. If the file changed in the meantime, the write is rejected and a toast says to try again.
- **Scenarios**: click a scenario header to fold it, or the `N scenarios` toggle to fold or unfold all of a requirement's scenarios.
- **Review**: select text in any rendered block. The selection's source range is kept and highlighted in `t.accent` at 25%, and the composer appears with focus. **Add comment** saves `{key, label, start, end, source, quote, note}` to `shared("cellar-openspec-gui.comments:<change or file path>")`, so comments survive restarts and are shared by every viewer of that change. Saved comments are highlighted in `t.ansi3` at 22% through `highlight_range`. If the text moved, the highlight follows the quoted Markdown found in the same block; if the quote is gone, no highlight is drawn.
- **Send** runs `hc send <terminal> <message>`, which pastes the message into the agent and presses Enter. The message lists each comment's location, its quote as `>` lines and the note, then asks the agent to revise the artifacts. The target is the terminal that was Cmd-clicked, else the first agent in the viewer's tab. On success the comments clear, a toast confirms, and `pane.focus {terminal}` moves to the agent. **Copy** puts the same message on the clipboard instead.
- Links inside the rendered Markdown: `http(s)` opens in the browser; relative `.md` links open in the viewer; other files open with `open`.
- Each pane remembers what it last showed (`localStorage.target`), so it reopens there after a restart.
- **Palette**: "OpenSpec viewer" splits a viewer to the right of the focused pane with no target. It shows the navigator for the repo of a terminal in that tab.

## Built from

- `mods/cellar-openspec-gui/mod.json`: `place: "none"`, two `link_handlers` rules (`/openspec/changes/(archive/)?[^/]+/?$` and `(?i)/openspec/(changes|specs)/.+\.(md|markdown)$`), one `palette` entry running `pane.split`.
- `link.js`: `handleLink` uses `panes()`, `setShared` and `run` (`pane.split`, `tab.new`, `cellar-openspec-gui.open`).
- `parse.js`: pure functions with no herdr imports (`changeDirOf`, `classifyChange`, `parseSpec`, `parseTasks`, `toggleTaskLine`, `anchorComment`, `reviewMessage`), tested by `node test/parse.test.mjs`.
- `project.js`: pure navigator rules (`parseWorktrees`, `isLinkedWorktree`, `baseLabel`, `branchLine`, `keepOpenspecDirs`, `statusPaths`, `touchedChanges`, `requirementCount`, `archiveDate`, `orderChanges`), tested by `node test/project.test.mjs`. The viewer runs `git` and `find` and passes their output in.
- `stage.js`: pure stage vocabulary shared by the viewer and the hook (`diskStage`, `liveStage`, `stageForSkill`, `stageForPrompt`, `slashCommand`, `pickChange`, `STAGES`), tested by `node test/stage.test.mjs`.
- `hooks/openspec-stage.mjs` (package root, outside the mod folder, so it isn't installed into Herdr): a Claude Code hook for `PreToolUse` (matcher `Skill`), `UserPromptSubmit`, `Stop` and `SessionEnd`. It reads the event JSON from stdin and, when `HC_TERMINAL_ID` is set, runs `hc label $HC_TERMINAL_ID openspec.stage=… openspec.change=…` through `execFile` with a 2s timeout. Each event does one thing: an OpenSpec skill or slash command sets the stage; the change label is set to the first argument word that names a folder in `openspec/changes/` (found by walking up from `cwd`), and removed if no word does; a plain prompt, `Stop` or `SessionEnd` removes both labels. It always exits 0 and prints nothing. It imports `../mods/cellar-openspec-gui/stage.js`.
- `main.js`: a `View` built from `TextView.markdown(...).selectable(true).on_selection_change().highlight_range().on_link_click()`, `TextareaState`/`Textarea`, `ScrollHandle`, and from herdr: `readTextFile`, `writeTextFile`, `watchFolder`, `exec` (`find`, `git`, `open`), `hc` (`send`), `shared`/`setShared`, `nextCommand`, `notify`, `panes`, `agents`, `terminals`, `focused`, `theme`, `settings`.
- Programs: `find`, `git`, `open` (macOS), `hc`. No network access. It reads Markdown files the user Cmd-clicks and files in their change folder; it writes only `tasks.md`, and only when a checkbox is clicked.

## Watch out

- Read props with `props()`. In testing, the `init` argument didn't carry the pane's props.
- `localStorage` is scoped by mod and props, so a pane's saved target only applies to that same pane. Comments live in `shared()` so every viewer sees them.
- Only OpenSpec paths are claimed; every other Markdown Cmd-click falls through to the usual opener. Widening the second rule to `(?i)\.(md|markdown)$` makes it a general Markdown viewer.
- Remote terminals: Herdr passes `link.path = null` for remote paths, so the handler passes and the usual opener runs. Only local files open.
- `hc send` presses Enter after pasting. Read the drawer before you send.
- No scrolling to a clicked line. `TextView` has no API to scroll to a source line, so `link.line` is stored but unused.
- `watchFolder` on a plain Markdown file watches its whole folder recursively; in a big repo root that can wake often. Reloads redraw only when content changed.
- Selections that span two rendered blocks don't map to one source range and are ignored.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/cellar-openspec-gui` passes, and `node test/parse.test.mjs` prints `parse tests passed`, and `node test/stage.test.mjs` prints `stage tests passed`.
- Opening a change shows a stage pill that matches its files, and ticking a task moves it from READY TO APPLY to APPLYING.
- With the hook configured, `/opsx:apply <change>` shows `Claude · applying` in the header while the turn runs, and it disappears when the turn ends.
- Cmd-clicking `openspec/changes/<name>/tasks.md` in an agent's output opens a pane to the right on the Tasks tab, with the progress bar matching the file's checkboxes.
- Cmd-clicking a delta spec opens on Specs, with ADDED/MODIFIED/REMOVED cards in their colors and foldable scenarios.
- A second Cmd-click in the same tab reuses the open viewer instead of adding a pane.
- Editing a file in the change updates the view within a second, without a manual refresh.
- Clicking a task checkbox changes that line in `tasks.md` on disk.
- Selecting text, adding a comment and pressing Send pastes the formatted review into the agent and clears the comments.
