# OpenSpec Viewer for Herdr

A [Herdr](https://herdr.dev) mod. Cmd-click an [OpenSpec](https://github.com/Fission-AI/OpenSpec) change or spec in an agent's output, and it opens rendered in a pane beside the agent.

![OpenSpec Viewer](preview.png)

- **One view per change.** Proposal, Design, Specs and Tasks tabs, plus a progress bar for the tasks.
- **Readable delta specs.** ADDED / MODIFIED / REMOVED / RENAMED requirements as colour-coded cards, with foldable scenarios.
- **Clickable tasks.** Ticking a box updates `tasks.md`.
- **Live.** The view follows the agent as it edits the files.
- **Review.** Select text, write a comment, and send all your comments to the agent in one message.
- **OpenSpec only.** Other `.md` files keep opening the usual way.

## Install

Ask your Herdr agent to add the mod from this repo, or do it by hand:

```sh
git clone <this repo> && cd herdr-openspec-viewer
./install.sh          # links mods/openspec-viewer into ~/.config/herdr-app/mods
```

Herdr adds the link handler to your personal layout the first time it sees the mod. If you're on a shipped layout, clone it first (Settings, or `layout.clone`).

To install a plain copy instead of a link, run `cp -R mods/openspec-viewer ~/.config/herdr-app/mods/`.

## Use

- Cmd-click a path such as `openspec/changes/add-thing/tasks.md` in a terminal.
- Or open the command palette and run **OpenSpec viewer** to choose from the repo's changes.

## Develop

Edits hot-reload in Herdr. After each change:

```sh
herdr-app check ~/.config/herdr-app/mods/openspec-viewer
node test/parse.test.mjs
node test/link-patterns.test.mjs
```

`RECIPE.md` describes the mod in enough detail to rebuild it from scratch, as herdr.dev/mods expects.
