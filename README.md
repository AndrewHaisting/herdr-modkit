# herdr-modkit

Layouts, mods and agent hooks for [Herdr](https://herdr.dev).

## Packages

| Package | Stability | What it does |
| --- | --- | --- |
| [daily&#8209;driver&#8209;layout](packages/daily-driver-layout) | In&nbsp;Development | A full layout with agents grouped by space, Git worktrees, usage and project-root shells. |
| [daily&#8209;driver&#8209;hotkeys](packages/daily-driver-hotkeys) | In&nbsp;Development | Add global shortcuts for new spaces, project shells and Agent Usage. |
| [agent&#8209;usage&#8209;gui](packages/agent-usage-gui) | In&nbsp;Development | Track quotas, pace, tokens, projects, models, and activity across Claude Code, Codex, and Antigravity (`agy`), plus OpenCode session activity. |
| [quota&#8209;lab](packages/quota-lab) | Experimental | Estimate remaining tokens and compare local usage from the command palette. |

## Quickstart

Open Herdr once, then clone the repository.

```sh
git clone https://github.com/AndrewHaisting/herdr-modkit.git
cd herdr-modkit
```

Run the command for each package you want.

```sh
./herdr-modkit install daily-driver-layout   # Includes Agent Usage
./herdr-modkit install daily-driver-hotkeys  # Requires Daily Driver Layout
./herdr-modkit install agent-usage-gui
./herdr-modkit install quota-lab             # Includes Agent Usage
```

To update linked files, run this from the repository directory.

```sh
git pull
```
