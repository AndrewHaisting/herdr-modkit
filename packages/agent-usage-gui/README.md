# Agent Usage

Track quota limits, token usage and active agents in Herdr.

**In Development**

## Table of contents

- [Supported agents](#supported-agents)
- [Setup](#setup)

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

Open **Agent Usage** from the command palette. The [Daily Driver Layout](../daily-driver-layout) includes the quota sidebar. [Daily Driver Hotkeys](../daily-driver-hotkeys) adds **Cmd+Shift+U**.
