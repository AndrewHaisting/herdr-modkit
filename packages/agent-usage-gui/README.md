# agent-usage-gui

Track quotas, pace, tokens, projects, models, and activity across Claude Code, ChatGPT, and Antigravity (`agy`) right in Herdr.

- **Sidebar widget (`props: { "role": "side" }`):** for Claude, ChatGPT, and Antigravity (Gemini Models, plus the Antigravity Claude/GPT 3P pool whenever used > 0%), shows the 5h and 7d windows side by side: used %, coloured by pace, the reset time (a countdown under 24h, else weekday and clock), and a bar with an even-pace tick. Hover a window for its details. Agents are sorted so the one furthest under its pace (judged by its tighter window) is on top; when the order changes, rows slide to their new places. In a collapsed sidebar (narrower than 160px) it switches to a rail showing the more urgent window per agent. Click anywhere to open the full dashboard.
- **Full dashboard (`Cmd+Shift+U`):** quota cards with projected burn, stacked activity bars by agent (`24h` / `7d` / `30d` / `All`), agent & project filters, model breakdown, biggest sessions, and a 26-week activity heatmap.
- **Zero dependencies:** pure Node (`>= 18`) collector + native Herdr `gpui-kit` UI.

## Data sources

| Agent | Quotas / limits | Transcript history |
| --- | --- | --- |
| **Claude Code** | `~/.claude/statusline/.usage-cache.json` | `~/.claude/projects/**/*.jsonl` |
| **ChatGPT** (Codex sessions) | `rate_limits` in `~/.codex/sessions/**/*.jsonl` | `~/.codex/{sessions,archived_sessions}/**/*.jsonl` |
| **Antigravity (`agy`)** | `agy usage --json` (cached 2 min; refresh bypasses TTL) | `~/.gemini/antigravity-cli/brain/*/transcript.jsonl` + `conversation_summaries.db` |

## State

`collect.mjs` is the only writer of `~/.local/state/agent-usage-gui/`:

- `agy-quota.json`: the cached Antigravity quota reading.
- `snapshot.json`: the last full scan. The dashboard and sidebar read it on open, and only full runs write it.
- `collect.lock`: held while a run refreshes `agy` or writes the snapshot.

Sidebars in several windows and the dashboard can poll at the same time. Only one of them calls `agy`; the others wait briefly and reuse its reading. If a run dies and leaves the lock behind, the next run takes it over once the owning process is gone or the lock is 30 seconds old.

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

The initial height is 136px. The widget resizes its layout block to fit the visible pools or the collapsed rail. If you use a different block ID, pass it as `props.block`.

## Test

```sh
node --test packages/agent-usage-gui/test/*.test.mjs
```
