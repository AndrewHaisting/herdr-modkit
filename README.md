# herdr-modkit

Layouts, mods and agent hooks for [Herdr](https://herdr.dev).

## Packages

| Package | What it does |
| --- | --- |
| [daily-driver](packages/daily-driver) | A full layout with agents grouped by space, Git worktrees, usage and project-root shells. |
| [agent-usage-gui](packages/agent-usage-gui) | Track quotas, pace, tokens, projects, models, and activity across Claude Code, Codex, and Antigravity (`agy`), plus OpenCode session activity. |
| [quota-lab](packages/agent-usage-gui#quota-lab) | Estimate remaining tokens and compare local usage from the command palette. Included with agent-usage-gui. |
| [herdr-usage](packages/herdr-usage) | Open a placeholder panel from Herdr’s command palette. |

Retiring the old tab updater? Run `./herdr-modkit remove tab-namer` to unregister its Claude, Codex and Antigravity hooks, then restart those agents.

## Install

```sh
git clone git@github.com:AndrewHaisting/herdr-modkit.git && cd herdr-modkit
./herdr-modkit                         # list packages
./herdr-modkit install daily-driver    # includes agent-usage-gui
herdr-app do layout.switch --name daily-driver
```

Open Herdr once before installing. Daily Driver needs jq and Node.js 18+ on Herdr's PATH. Review [its shortcuts and Antigravity hook](packages/daily-driver) before installing. For the standalone usage panel, run `./herdr-modkit install agent-usage-gui`.

- By default, layouts and mods are linked into `~/.config/herdr-app/`. Run `git pull --ff-only` to update linked files. Rerun install for new files, shortcuts or hook registrations.
- Prefer a plain copy? Add `--copy`.
- Some packages are agent hooks instead of (or as well as) a mod. For those, `install` adds the hooks to `~/.claude/settings.json`, `~/.codex/hooks.json` and/or `~/.gemini/config/hooks.json`, pointing at this checkout, and `remove` takes them out again. Nothing else in your settings changes.
- Some mods come with keys. `install` binds them in your `keys.json` (with `jq`), saving anything they replace, and `remove` puts it back.
- Changed your mind? Run `./herdr-modkit remove <name>`. No hard feelings.
- You can also ask your Herdr agent to install a mod from here.

Each package keeps the usual `mods/<id>/` layout, so [herdr-pkg](https://github.com/manastalukdar/herdr-pkg) can install them too.

## Mods I use

These aren't mine, but they're on my machine and I'd recommend them.

- **[Agent Usage](https://github.com/stefanoginella/herdr-powertools/tree/main/packages/agent-usage)** by stefanoginella shows whether your Claude Code and Codex limits will last the week, and where the usage went. It's part of [herdr-powertools](https://github.com/stefanoginella/herdr-powertools), which is worth a browse too.

## Adding a mod

Give it a folder under `packages/`, and start the README with a one-line blurb, since that's what `./herdr-modkit` shows:

```
packages/<name>/
  README.md        # first line under the title = the blurb
  layouts/<name>.json  # optional window layout
  dependencies.txt     # optional mod packages, one per line
  mods/<name>/     # mod.json, main.js, …
  claude-hooks.json  # optional: Claude Code hooks for ./herdr-modkit to install
  codex-hooks.json   # optional: same grouped format as Claude Code
  agy-hooks.json     # optional: Antigravity hooks for ./herdr-modkit to install
  keys.json        # optional: keys ./herdr-modkit install binds, in Herdr's keys.json format
  test/            # optional
```

`claude-hooks.json` is shaped like the `hooks` key of `~/.claude/settings.json`, and `agy-hooks.json` is shaped like `~/.gemini/config/hooks.json`, with `{pkg}` standing for the package's folder. A package can have either without a `mods/` folder.

Then add a row to the table above.
