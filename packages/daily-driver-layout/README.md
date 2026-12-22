# Daily Driver Layout

A Herdr layout for managing agents, Git worktrees and terminals by project.

Hover over an agent in the expanded sidebar to see its Git worktree and terminal working directory. For local Codex and Antigravity agents, the tooltip also shows the file or command path that pointed to a linked worktree when available. If Git cannot verify that path, the sidebar falls back to the terminal directory.

**In Development**

## Table of contents

- [Supported features](#supported-features)
- [Setup](#setup)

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
