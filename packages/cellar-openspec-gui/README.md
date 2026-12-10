# cellar-openspec-gui

Read and review [OpenSpec](https://github.com/Fission-AI/OpenSpec) changes right next to the agent that's writing them.

Cmd-click a change or spec path in a terminal, and it opens rendered in a pane beside it.

- **One view per change.** Proposal, Design, Specs and Tasks as tabs, with a progress bar for the tasks.
- **Readable delta specs.** ADDED / MODIFIED / REMOVED / RENAMED requirements show as colour-coded cards, and scenarios fold.
- **Clickable tasks.** Tick a box and `tasks.md` updates.
- **Live.** The view follows along as the agent edits.
- **Where it stands.** A stage pill reads Ready to apply, Applying, Ready to archive or Archived, from the change's files; a change still being drafted shows none.
- **Review.** Select text, leave a comment, then send all your comments to the agent in one go.
- **OpenSpec only.** Other `.md` files open the usual way.

## Install

From the repo root:

```sh
./cellar install cellar-openspec-gui
```

The first time Herdr sees the mod, it adds the link handler to your personal layout. If you're on a shipped layout, clone it first (Settings, or `layout.clone`).

## Use

- Cmd-click a path like `openspec/changes/add-thing/tasks.md` in a terminal.
- Or open the command palette and run **OpenSpec viewer**. With nothing open, it shows the project: your branch compared to the base, the active changes, the specs and the archive. Each change shows where it stands (Drafting, Ready, a task count like `4/9`, or Archive), and a green dot when its files differ from the base branch in this checkout; those come first. Click one to open it, and **‹ Project** to come back. It finds `openspec/` folders anywhere in the repo, up to four levels down.

### As a side panel

Put the viewer in your layout as a block with `"props": { "panel": true }` (in a hidden column with an id), and add a button that runs `layout.show` / `layout.hide` on it. The panel follows the focused tab: it shows that tab's repo, and goes back to the change you last had open there. While it's showing, Cmd-clicks open in it.

## Upgrading

Earlier versions came with an optional Claude Code hook, `hooks/openspec-stage.mjs`, that showed what the agent was doing. It's gone: the viewer now shows only what the files on disk say. If you added it, remove the `openspec-stage.mjs` entries from `PreToolUse`, `UserPromptSubmit`, `Stop` and `SessionEnd` in `~/.claude/settings.json`.

## Develop

If the mod is linked, your edits hot-reload in Herdr. After a change, run:

```sh
herdr-app check ~/.config/herdr-app/mods/cellar-openspec-gui
node test/parse.test.mjs
node test/stage.test.mjs
node test/link-patterns.test.mjs
node test/project.test.mjs
```

`RECIPE.md` describes the mod closely enough to rebuild it from scratch. The mod's own specs live in `openspec/`.
