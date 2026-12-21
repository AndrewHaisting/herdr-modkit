# Daily Driver

Group agents and worktrees by space, track usage and open shells at the project root.

![Illustrative preview with sample projects](preview.png)

## Set up a Mac

Install Herdr and open it once to create its default files. Install Git, jq and Node.js 18 or later. The usage panel runs `node` from Herdr's PATH. If you use a shell version manager, make sure the desktop app can also find Node. Python 3, lsof and sqlite3 enable additional agent details.

From a trusted checkout, run the following commands.

```sh
./herdr-modkit install daily-driver
herdr-app do layout.switch --name daily-driver
```

The installer links the layout and its five mods, installs [agent-usage-gui](../agent-usage-gui) if missing, and merges global shortcuts. It keeps existing layouts. Switch back with `herdr-app do layout.switch --name main`.

| Shortcut | Action |
| --- | --- |
| Cmd+N | Pick a folder to create a local space. Remote spaces use Herdr's normal flow. |
| Cmd+T | Start a shell in the space's root folder. |
| Cmd+Shift+U | Open Agent Usage when installed with its shortcut. |

## What runs

- The sidebar uses Herdr, Git and local tools to display branches, diffs, process and session details. It fetches the base branch from origin in the background at most once every five minutes per tracked repository. This can also run on connected machines.
- Agent Usage reads local agent history and quota caches and can invoke `agy usage`. Each laptop supplies its own data. See the [data sources](../agent-usage-gui#data-sources) for agent-specific setup.
- Installation registers an Antigravity hook in `~/.gemini/config/hooks.json` even if Antigravity is absent. It records the current linked worktree path per terminal in `~/.local/state/herdr-agent-cwd/`. The hook runs from the checkout even with `--copy`.

## Update or remove

Review upstream changes before running `git pull --ff-only`. Linked files update in place. Rerun install after moving the checkout or when new mods, keys or hook definitions are added. For a copy install, remove and reinstall to refresh the copies. Back up local edits first.

```sh
herdr-app do layout.switch --name main
./herdr-modkit remove daily-driver
```

Removal unregisters the worktree hook and restores shortcuts you haven't rebound. Agent Usage remains available for other layouts. To remove it too, run `./herdr-modkit remove agent-usage-gui`.
