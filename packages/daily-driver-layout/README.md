# Daily Driver Layout

A Herdr layout for managing agents, Git worktrees and terminals by project.

**In Development**

## Table of contents

- [Supported features](#supported-features)
- [Setup](#setup)
- [Supported hotkeys](#supported-hotkeys)
- [Agent instructions](#agent-instructions)

## Supported features

| Feature | How it works |
| --- | --- |
| Directories | The sidebar groups agents and terminals by the directory they are running in. Change directory in a terminal and it moves to match. Subfolders stay under their Git checkout. |
| Git worktrees | The sidebar nests worktrees under their main checkout and uses Git to show branches and changes. It periodically fetches the base branch from origin, including on connected machines. |
| Antigravity | A hook tracks the worktree each agent is using. |
| Sidebar footer | Click **This computer** or the active machine name to switch, add or manage machines. The gear opens Settings. |
| Usage | [Agent Usage](../agent-usage-gui) shows quotas in the sidebar. Click the widget to open the dashboard. |

## Setup

On macOS, open Herdr once and make sure Git, jq and Node.js 18+ are available. From the repository root, run

```sh
./herdr-modkit install daily-driver-layout
herdr-app do layout.switch --name daily-driver-layout
```

The installer adds Agent Usage if needed and registers the Antigravity hook.

**Claude Code quotas** require a custom Claude Code status line that updates `~/.claude/statusline/.usage-cache.json`. The layout installer leaves your status line settings unchanged. Without the cache, token usage and active agents still appear in the dashboard. See [Agent Usage](../agent-usage-gui#claude-code-quotas) for the cache format.

## Supported hotkeys

The first install saves your existing bindings and applies these shortcuts **across all Herdr layouts**. Reinstalling reapplies the shortcuts and **overwrites later edits without saving them**. Use `--no-hotkeys` to keep your edits.

| Shortcut | Action |
| --- | --- |
| **Cmd+N** | Pick a folder for a new Herdr space. |
| **Cmd+T** | Open a shell in the focused terminal’s reported worktree, Git checkout root or current folder. |
| **Cmd+Shift+U** | Open the Agent Usage dashboard. |

To leave your current bindings untouched, including any shortcuts already installed, run

```sh
./herdr-modkit install daily-driver-layout --no-hotkeys
```

To undo shortcuts already installed without removing the layout, run `./herdr-modkit remove daily-driver-hotkeys`. This command still works for users of the former standalone package. Removing the layout also restores previous bindings and keeps any shortcuts you changed since the last time the installer applied them.

## Agent instructions

To help distinguish agents working side by side, copy this section into your project's `AGENTS.md`.

```markdown
## Working in Herdr

When running inside Herdr (`$HC_TERMINAL_ID` is set), read the Herdr skill
with `herdr-app --skill` at the start of the session. Before managing
terminals or other agents, read `hc --skill`.

Once you know the task, give your tab a short, specific name.

1. Run `herdr-app ls` and find the tab containing `$HC_TERMINAL_ID`.
   If you can't identify it, skip the rename. Focus may be on another tab.
2. Use the enclosing tab's ID in place of <tab-id> and adapt the example name.
   `herdr-app do tab.rename --id "<tab-id>" --name "Fix login redirect"`
3. Update the name when the task changes. Keep it stable through routine
   steps like running tests or opening a PR.

Leave the user's focus alone. Only open new tabs or spaces when asked,
and give each one a descriptive name.
```
