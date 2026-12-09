# herdr-modkit

A cellar of [Herdr](https://herdr.dev) mods. Have a look around, take what you need and leave what you don't.

## On the shelves

| Mod | What it does |
| --- | --- |
| [cellar-openspec-gui](packages/cellar-openspec-gui) | Read and review OpenSpec changes in a pane right next to the agent that's writing them. |

More as they get made.

## Take one (à la carte)

```sh
git clone git@github.com:AndrewHaisting/herdr-modkit.git && cd herdr-modkit
./cellar                                 # see what's here
./cellar install cellar-openspec-gui     # take one
```

- By default, mods get linked into `~/.config/herdr-app/mods`, so a `git pull` keeps them fresh.
- Prefer a plain copy? Add `--copy`.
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
  test/            # optional
```

Then add a row to the table above.
