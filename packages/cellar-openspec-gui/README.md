# cellar-openspec-gui

Read and review [OpenSpec](https://github.com/Fission-AI/OpenSpec) changes right next to the agent that's writing them.

Cmd-click a change or spec path in a terminal, and it opens rendered in a pane beside it.

- **One view per change.** Proposal, Design, Specs and Tasks as tabs, with a progress bar for the tasks.
- **Readable delta specs.** ADDED / MODIFIED / REMOVED / RENAMED requirements show as colour-coded cards, and scenarios fold.
- **Clickable tasks.** Tick a box and `tasks.md` updates.
- **Live.** The view follows along as the agent edits.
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
- Or open the command palette and run **OpenSpec viewer** to pick from the repo's changes.

### As a side panel

Put the viewer in your layout as a block with `"props": { "panel": true }` (in a hidden column with an id), and add a button that runs `layout.show` / `layout.hide` on it. The panel follows the focused tab: it shows that tab's repo, and goes back to the change you last had open there. While it's showing, Cmd-clicks open in it.

## Develop

If the mod is linked, your edits hot-reload in Herdr. After a change, run:

```sh
herdr-app check ~/.config/herdr-app/mods/cellar-openspec-gui
node test/parse.test.mjs
node test/link-patterns.test.mjs
```

`RECIPE.md` describes the mod closely enough to rebuild it from scratch. The mod's own specs live in `openspec/`.
