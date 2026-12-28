# Daily Driver Layout

A custom Herdr layout for switching between panes from the sidebar.

> [!IMPORTANT]
> This README is intended to be read by humans.

## Table of contents

- [Supported features](#supported-features)
- [Setup](#setup)
  - [Claude Code quotas](#claude-code-quotas)
- [Supported hotkeys](#supported-hotkeys)
- [Agent instructions](#agent-instructions)

## Supported features
### Directories, not Spaces
The idea of "Spaces" in herdr always confused me. Instead, the custom sidebar groups terminals and agents by the repo or directory they are running in.
For local Claude Code and Codex sessions, the sidebar uses recent file edits and shell commands to identify a linked Git worktree. Hover over an agent to see the path and how the sidebar picked it. This works best when you start the agent inside the repository. Complex shell scripts can hide the working directory.
Drag an agent, a directory or a whole computer’s header to reorder the sidebar.
### Panes, not Tabs
Select an agent or terminal in the sidebar to focus its pane. Split a pane to work side by side. **Cmd+W** closes only the focused pane and leaves the other splits open.

Each agent’s sidebar row and pane header follow its live terminal title. Rename a pane to override its title, or clear the pane name to follow the agent again.
### Right-click menu
Right-click an agent or terminal in the sidebar to
- **Pin** or **Unpin** it. Pinned rows stay at the top of their directory. Daily Driver asks before closing a pinned terminal or a terminal whose pinned helpers would also exit.
- **Mark unread** or **Mark read**. An unread row gets the same dot as an agent that just finished, and Option+Shift+Up/Down stops at it. Focusing the row again clears it. Agents that are working, need you or just finished already show a status, so they don't offer Mark unread.
- **Rename** it.
- **Close** it, which ends its terminal.
### Agent Usage GUI
View your usage quotas and overall usage.
## Setup

On macOS, open Herdr once and make sure Git, jq and Node.js 18+ are available. For Claude Code and Codex worktree detection, Herdr also needs Python 3.8+ and Git with `worktree list --porcelain -z` on its PATH. Without them the sidebar falls back to the terminal directory. If you use `CLAUDE_CONFIG_DIR`, set it in Herdr’s environment so the sidebar can find your sessions.

From the repository root, run

```sh
./herdr-modkit install daily-driver-layout
herdr-app do layout.switch --name daily-driver-layout
```

The installer adds Agent Usage if needed and registers the Antigravity hook.

### Claude Code quotas

Token usage and activity work out of the box. To show quota limits and reset times, paste this into Claude Code:

```text
Set up my Claude Code status line for Herdr. Keep any existing output.
When rate_limits is available, write ~/.claude/statusline/.usage-cache.json
(create the directory if needed). Map five_hour and seven_day used_percentage
to fiveHour and sevenDay, and resets_at to fiveHourResets and sevenDayResets.
```

## Agent instructions

To help make the most of the custom layout, copy this section into your project or global `AGENTS.md`:

```markdown
## Working in Herdr

Before the first `hc` command each session, read and follow `hc --skill` and `herdr-app --skill`.

When `$HC_TERMINAL_ID` is set, follow these preferences.

- If you can rename the current session, give it a specific title of about four words describing the goal. Update the title when the goal changes.
- When delegating work to subagents or companion processes, launch each one in a separate Herdr terminal using `hc run --bg`. This keeps subagents visible in the sidebar.
```

## Supported hotkeys

These shortcuts only work while Daily Driver Layout is active. Your other layouts keep their own bindings. Linked installs get the new **Cmd+W** behavior on `git pull`. If an older version applied shortcuts globally, reinstall to limit them to this layout. Reinstalling reapplies the shortcuts and **overwrites later edits without saving them**. Use `--no-hotkeys` to keep your edits.

| Shortcut | Action |
| --- | --- |
| **Cmd+N** | Pick a folder for a new Herdr space. |
| **Cmd+T** | Open a shell in the focused terminal’s main checkout root or current folder. |
| **Cmd+Shift+U** | Open the Agent Usage dashboard. |
| **Cmd+W** / **Cmd+Shift+W** | Close the focused pane. Asks first if a pinned terminal would exit. |
| **Option+Up** / **Option+Down** | Focus the previous or next visible agent or terminal in the sidebar. |
| **Option+Shift+Up** / **Option+Shift+Down** | Jump to the previous or next row needing attention (blocked, done or marked unread), unfolding its directory if needed. |

To leave your current bindings untouched, including any shortcuts already installed, run

```sh
./herdr-modkit install daily-driver-layout --no-hotkeys
```

To undo shortcuts already installed without removing the layout, run `./herdr-modkit remove daily-driver-hotkeys`. This command still works for users of the former standalone package. Removing the layout also restores previous bindings and keeps any shortcuts you changed since the last time the installer applied them.