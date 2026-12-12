# herdr-modkit

A cellar of [Herdr](https://herdr.dev) mods. Have a look around, take what you need and leave what you don't.

## On the shelves

| Mod | What it does |
| --- | --- |
| [agent-usage-gui](packages/agent-usage-gui) | Track quotas, pace, tokens, projects, models, and activity across Claude Code, Codex, and Antigravity (`agy`). |
| [cellar-openspec-gui](packages/cellar-openspec-gui) | Read and review OpenSpec changes in a pane right next to the agent that's writing them. |
| [fork-session](packages/fork-session) | Press Cmd+Shift+T in a Claude Code or Codex tab to fork its conversation into a new tab. |
| [herdr-usage](packages/herdr-usage) | Open a placeholder panel from Herdr’s command palette. |
| [tab-namer](packages/tab-namer) | Keeps each Claude Code, Codex and Antigravity (`agy`) tab named after what the session is doing now. Agent hooks, no mod. |

More as they get made.

## Take one (à la carte)

```sh
git clone git@github.com:AndrewHaisting/herdr-modkit.git && cd herdr-modkit
./cellar                                 # see what's here
./cellar install cellar-openspec-gui     # take one
```

- By default, mods get linked into `~/.config/herdr-app/mods`, so a `git pull` keeps them fresh.
- Prefer a plain copy? Add `--copy`.
- Some packages are agent hooks instead of (or as well as) a mod. For those, `install` adds the hooks to `~/.claude/settings.json`, `~/.codex/hooks.json` and/or `~/.gemini/config/hooks.json`, pointing at this checkout, and `remove` takes them out again. Nothing else in your settings changes.
- Some mods come with keys. `install` binds them in your `keys.json` (with `jq`), saving anything they replace, and `remove` puts it back.
- Changed your mind? Run `./cellar remove <name>`. No hard feelings.
- You can also ask your Herdr agent to install a mod from here.

Each package keeps the usual `mods/<id>/` layout, so [herdr-pkg](https://github.com/manastalukdar/herdr-pkg) can install them too.

## Mods I use

These aren't mine, but they're on my machine and I'd recommend them.

- **[Agent Usage](https://github.com/stefanoginella/herdr-powertools/tree/main/packages/agent-usage)** by stefanoginella shows whether your Claude Code and Codex limits will last the week, and where the usage went. It's part of [herdr-powertools](https://github.com/stefanoginella/herdr-powertools), which is worth a browse too.

## Adding a mod

Give it a folder under `packages/`, and start the README with a one-line blurb, since that's what `./cellar` shows:

```
packages/<name>/
  README.md        # first line under the title = the blurb
  mods/<name>/     # mod.json, main.js, …
  claude-hooks.json  # optional: Claude Code hooks for ./cellar to install
  codex-hooks.json   # optional: same grouped format as Claude Code
  agy-hooks.json     # optional: Antigravity hooks for ./cellar to install
  keys.json        # optional: keys ./cellar install binds, in Herdr's keys.json format
  test/            # optional
```

`claude-hooks.json` is shaped like the `hooks` key of `~/.claude/settings.json`, and `agy-hooks.json` is shaped like `~/.gemini/config/hooks.json`, with `{pkg}` standing for the package's folder (see [tab-namer](packages/tab-namer/claude-hooks.json) and [agy-hooks.json](packages/tab-namer/agy-hooks.json)). A package can have either without a `mods/` folder.

Then add a row to the table above.
