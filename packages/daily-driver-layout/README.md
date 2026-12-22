# Daily Driver Layout

A Herdr layout for managing agents, Git worktrees and terminals by project.

**In Development**

## Table of contents

- [Supported features](#supported-features)
- [Setup](#setup)
- [Agent instructions](#agent-instructions)

## Supported features

| Feature | How it works |
| --- | --- |
| Projects | Each Herdr space groups agents and terminals around a project folder. |
| Git worktrees | The sidebar uses Git to show branches and changes. It periodically fetches the base branch from origin, including on connected machines. |
| Antigravity | A hook tracks the worktree each agent is using. |
| Sidebar footer | Click **This computer** or the active machine name to switch, add or manage machines. The gear opens Settings. |
| Usage | [Agent Usage](../agent-usage-gui) shows quotas in the sidebar. Click the widget to open the dashboard. |

## Setup

On macOS, open Herdr once and make sure Git, jq and Node.js 18+ are available. From the repository root, run

```sh
./herdr-modkit install daily-driver-layout
herdr-app do layout.switch --name daily-driver-layout
```

The installer adds Agent Usage if needed and registers the Antigravity hook. For optional global shortcuts, install [Daily Driver Hotkeys](../daily-driver-hotkeys) separately.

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
