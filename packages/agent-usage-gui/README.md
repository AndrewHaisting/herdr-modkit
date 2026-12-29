# Agent Usage

Track quota limits, token usage and active agents in Herdr.

> [!IMPORTANT]
> This README is intended to be read by humans.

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

The dashboard charts local token usage and estimated costs over time. Choose **Model** or **Client** and use **All projects** to filter either view by project.

**T3 Code** groups usage from local sessions linked to T3. The collector reads the Codex originator and, when available, uses `sqlite3` to match native session IDs in `~/.t3/userdata/statev2.sqlite` read-only. Token counts come from the local activity sources above, so T3 sessions count once. Sessions without a T3 match appear under their native client, such as Codex CLI or Claude Code CLI. Sessions stored only on a remote machine are excluded.
For agents with quota data, it also shows how quickly you’re using your quota and when it resets. Herdr supplies the list of working agents.

## Setup

Open Herdr once and make sure Node.js 18+ is installed and `node` works in your terminal. From the repository root, run

```sh
./herdr-modkit install agent-usage-gui
```

Open **Agent Usage** from the command palette. The [Daily Driver Layout](../daily-driver-layout) includes the quota sidebar and binds **Cmd+Shift+U** to open the dashboard.

### Claude Code quotas

Token usage and activity work out of the box. To show quota limits and reset times, paste this into Claude Code:

```text
Set up my Claude Code status line for Herdr. Keep any existing output.
When rate_limits is available, write ~/.claude/statusline/.usage-cache.json
(create the directory if needed). Map five_hour and seven_day used_percentage
to fiveHour and sevenDay, and resets_at to fiveHourResets and sevenDayResets.
```
