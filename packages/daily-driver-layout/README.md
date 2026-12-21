# Daily Driver Layout

A Herdr layout for managing agents, Git worktrees and terminals by project.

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
| Usage | [Agent Usage](../agent-usage-gui) shows quotas in the sidebar and opens a dashboard with **Cmd+Shift+U**. |

## Setup

On macOS, open Herdr once and make sure Git, jq and Node.js 18+ are available. From the repository root, run

```sh
./herdr-modkit install daily-driver-layout
herdr-app do layout.switch --name daily-driver-layout
```

The installer adds Agent Usage if needed and registers the Antigravity hook. It binds **Cmd+N** to create a space and **Cmd+T** to open a shell at the project root. Both shortcuts apply across layouts.
