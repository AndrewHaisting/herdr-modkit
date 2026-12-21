# herdr-modkit

Layouts, mods and agent hooks for [Herdr](https://herdr.dev).

## Packages

| Package | Stability | What it does |
| --- | --- | --- |
| [daily-driver-layout](packages/daily-driver-layout) | In Development | A full layout with agents grouped by space, Git worktrees, usage and project-root shells. |
| [agent-usage-gui](packages/agent-usage-gui) | In Development | Track quotas, pace, tokens, projects, models, and activity across Claude Code, Codex, and Antigravity (`agy`), plus OpenCode session activity. |
| [quota-lab](packages/quota-lab) | Experimental | Estimate remaining tokens and compare local usage from the command palette. |

Quota Lab is opt-in. Run `./herdr-modkit install quota-lab` to add it, including Agent Usage if needed. If you previously installed the bundled version, run `./herdr-modkit remove quota-lab` after pulling, then reinstall it if you want to keep it.

Upgrading from `daily-driver`? Switch to the main layout with `herdr-app do layout.switch --name main`, then run `./herdr-modkit remove daily-driver` before installing `daily-driver-layout`. Agent Usage stays installed.

Retiring the old tab updater? Run `./herdr-modkit remove tab-namer` to unregister its Claude, Codex and Antigravity hooks, then restart those agents.

## Install

```sh
git clone git@github.com:AndrewHaisting/herdr-modkit.git && cd herdr-modkit
./herdr-modkit                         # list packages
./herdr-modkit install daily-driver-layout    # includes agent-usage-gui
herdr-app do layout.switch --name daily-driver-layout
```

Open Herdr once before installing. Daily Driver Layout needs jq and Node.js 18+ on Herdr's PATH. Review [its shortcuts and Antigravity hook](packages/daily-driver-layout) before installing. For the standalone usage panel, run `./herdr-modkit install agent-usage-gui`.

- By default, layouts and mods are linked into `~/.config/herdr-app/`. Run `git pull --ff-only` to update linked files. Rerun install for new files, shortcuts or hook registrations.
- Prefer a plain copy? Add `--copy`.
- Some packages are agent hooks instead of (or as well as) a mod. For those, `install` adds the hooks to `~/.claude/settings.json`, `~/.codex/hooks.json` and/or `~/.gemini/config/hooks.json`, pointing at this checkout, and `remove` takes them out again. Nothing else in your settings changes.
- Some mods come with keys. `install` binds them in your `keys.json` (with `jq`), saving anything they replace, and `remove` puts it back.
- Changed your mind? Run `./herdr-modkit remove <name>`. No hard feelings.
- You can also ask your Herdr agent to install a mod from here.

Each package keeps the usual `mods/<id>/` layout, so [herdr-pkg](https://github.com/manastalukdar/herdr-pkg) can install them too.

`claude-hooks.json` is shaped like the `hooks` key of `~/.claude/settings.json`, and `agy-hooks.json` is shaped like `~/.gemini/config/hooks.json`, with `{pkg}` standing for the package's folder. A package can have either without a `mods/` folder.

Then add a row to the table above.
