# agent-usage-gui

Track quotas, pace, tokens, projects, models, and activity across Claude Code, Codex, and Antigravity (`agy`) right in Herdr.

- **Sidebar widget (`props: { "role": "side" }`):** for Claude, Codex, and Antigravity (Gemini Models, plus the Antigravity Claude/GPT 3P pool whenever used > 0%), shows the 5h and 7d windows side by side: used %, coloured by pace, the reset time (a countdown under 24h, else weekday and clock), and a bar with an even-pace tick. Hover a window for its details. In a collapsed sidebar (narrower than 160px) it switches to a rail showing the more urgent window per agent. Click anywhere to open the full dashboard.
- **Full dashboard (`Cmd+Shift+U`):** quota cards with projected burn, stacked activity bars by agent (`24h` / `7d` / `30d` / `All`), agent & project filters, model breakdown, biggest sessions, and a 26-week activity heatmap.
- **Zero dependencies:** pure Node (`>= 18`) collector + native Herdr `gpui-kit` UI.

## Data sources

| Agent | Quotas / limits | Transcript history |
| --- | --- | --- |
| **Claude Code** | `~/.claude/statusline/.usage-cache.json` | `~/.claude/projects/**/*.jsonl` |
| **Codex** | `rate_limits` in `~/.codex/sessions/**/*.jsonl` | `~/.codex/{sessions,archived_sessions}/**/*.jsonl` |
| **Antigravity (`agy`)** | `agy usage --json` (cached 2 min; refresh bypasses TTL) | `~/.gemini/antigravity-cli/brain/*/transcript.jsonl` + `conversation_summaries.db` |

## Install

From the repo root:

```sh
./cellar install agent-usage-gui
```

This links the mod into `~/.config/herdr-app/mods/agent-usage-gui` and binds `Cmd+Shift+U` to open the dialog.

To add the sidebar widget to your layout (for example in `~/.config/herdr-app/layouts/andy.json`), place a block in your sidebar column:

```json
{
  "id": "agent-usage-gui",
  "type": "block",
  "content": { "mod": "agent-usage-gui", "props": { "role": "side" } },
  "size": { "px": 136 }
}
```

The widget needs about 60px per agent pool: about `136` for two agents and `196` for three.

## Test

```sh
node --test packages/agent-usage-gui/test/*.test.mjs
```
