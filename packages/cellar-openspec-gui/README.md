# cellar-openspec-gui

Read and review [OpenSpec](https://github.com/Fission-AI/OpenSpec) changes right next to the agent that's writing them.

Cmd-click a change or spec path in a terminal, and it opens rendered in a pane beside it.

- **One view per change.** Proposal, Design, Specs and Tasks as tabs, with a progress bar for the tasks.
- **Readable delta specs.** ADDED / MODIFIED / REMOVED / RENAMED requirements show as colour-coded cards, and scenarios fold.
- **Clickable tasks.** Tick a box and `tasks.md` updates.
- **Live.** The view follows along as the agent edits.
- **Where it stands.** A stage pill reads Ready to apply, Applying, Applied or Archived, from the change's files; a change still being drafted shows none. With the optional hook, the header also shows what the agent beside it is doing right now, such as "Claude · applying".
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
- Or open the command palette and run **OpenSpec viewer**. With nothing open, it shows the project: your branch compared to the base, the active changes (the ones you're working on first, with `uncommitted`, `on branch` or agent badges), the specs and the archive. Click one to open it, and **‹ Project** to come back. It finds `openspec/` folders anywhere in the repo, up to four levels down.

### As a side panel

Put the viewer in your layout as a block with `"props": { "panel": true }` (in a hidden column with an id), and add a button that runs `layout.show` / `layout.hide` on it. The panel follows the focused tab: it shows that tab's repo, and goes back to the change you last had open there. While it's showing, Cmd-clicks open in it.

## Live stage (optional)

The stage pill works on its own. To also see when Claude Code is running an OpenSpec workflow (explore, propose, apply, archive, sync, update, verify), add the hook in `hooks/openspec-stage.mjs` to `~/.claude/settings.json`. Use the absolute path to your checkout:

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Skill", "hooks": [{ "type": "command", "command": "node /path/to/herdr-modkit/packages/cellar-openspec-gui/hooks/openspec-stage.mjs" }] }
    ],
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "node /path/to/herdr-modkit/packages/cellar-openspec-gui/hooks/openspec-stage.mjs" }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "node /path/to/herdr-modkit/packages/cellar-openspec-gui/hooks/openspec-stage.mjs" }] }
    ],
    "SessionEnd": [
      { "hooks": [{ "type": "command", "command": "node /path/to/herdr-modkit/packages/cellar-openspec-gui/hooks/openspec-stage.mjs" }] }
    ]
  }
}
```

When an OpenSpec skill or slash command starts, the hook sets `openspec.stage` (and `openspec.change`, when the arguments name a change) on the agent's terminal with `hc label`. It removes them when the turn ends, or when you send a prompt that isn't an OpenSpec command. Outside Herdr it does nothing. It never prints anything or blocks the agent.

`./cellar install cellar-openspec-gui` doesn't add these hooks. To turn the live stage off, remove these entries.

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
