# Quota Lab

Estimate how many tokens you have left and compare recent usage across agents.

**Experimental**

## Table of contents

- [Supported estimates](#supported-estimates)
- [Setup](#setup)

## Supported estimates

| Agents | What you can see |
| --- | --- |
| Claude Code, Codex and Antigravity | Estimated capacity and remaining tokens for each available quota window, plus seven days of activity |
| OpenCode v2 | Seven days of activity by provider. Local records cannot identify the subscription behind each request. |

Quota Lab matches changes in [Agent Usage](../agent-usage-gui) quota readings with token counts in local logs. After three samples, it uses the median tokens per percentage point to estimate what remains. Switching models or working on another device can make estimates less accurate.

## Setup

Open Herdr once and make sure Node.js 18+ is installed and `node` works in your terminal. From the repository root, run

```sh
./herdr-modkit install quota-lab
```

This installs Agent Usage if needed. Open **Quota Lab · Estimate remaining tokens** from the command palette.
