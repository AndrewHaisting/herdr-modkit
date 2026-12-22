# Agent Usage

Track quota limits, token usage and active agents in Herdr.

**In Development**

## Table of contents

- [Supported agents](#supported-agents)
- [Setup](#setup)
  - [Claude Code quotas](#claude-code-quotas)

## Supported agents

| Agent | Quota source | Activity source |
| --- | --- | --- |
| Claude Code | Local status line usage cache | Project transcripts |
| Codex | Rate limits recorded in sessions | Current and archived session logs |
| Antigravity | `agy usage --json` | Local transcripts and conversation summaries |
| OpenCode v2 | Unsupported | Local database read with `sqlite3` |

The dashboard breaks down local activity by project, model and session. For agents with quota data, it also shows how quickly you’re using your quota and when it resets. Herdr supplies the list of working agents.

## Setup

Open Herdr once and make sure Node.js 18+ is installed and `node` works in your terminal. From the repository root, run

```sh
./herdr-modkit install agent-usage-gui
```

Open **Agent Usage** from the command palette. The [Daily Driver Layout](../daily-driver-layout) includes the quota sidebar and binds **Cmd+Shift+U** to open the dashboard.

### Claude Code quotas

To show Claude Code quotas in the dashboard and sidebar, configure a custom Claude Code status line that updates `~/.claude/statusline/.usage-cache.json`. The installer leaves your status line settings unchanged.

The cache must contain at least one numeric percentage. For the five-hour limit, use `fiveHour` or `fiveHour.pct`. For the weekly limit, use `sevenDay` or `week.pct`.

Without this cache, you can still see Claude Code token usage, cost history and active agents.
