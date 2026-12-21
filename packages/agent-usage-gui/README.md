# agent-usage-gui

Track quotas, pace, tokens, projects, models, and activity across Claude Code, ChatGPT, Antigravity (`agy`), and OpenCode right in Herdr.

- **Sidebar widget (`props: { "role": "side" }`):** for Claude, ChatGPT, and Antigravity (Gemini Models, plus the Antigravity Claude/GPT 3P pool whenever used > 0%), shows the 5h and 7d windows side by side: used %, coloured by pace, the reset time (a countdown under 24h, else weekday and clock), and a bar with an even-pace tick. Hover a window for its details. Agents are sorted so the one furthest under its pace (judged by its tighter window) is on top; when the order changes, rows slide to their new places. In a collapsed sidebar (narrower than 160px) it switches to a rail showing the more urgent window per agent. Click anywhere to open the full dashboard.
- **Full dashboard (`Cmd+Shift+U`):** quota cards with projected burn, stacked activity bars by agent (`24h` / `7d` / `30d` / `All`), agent & project filters, model breakdown, biggest sessions, and a 26-week activity heatmap.
- **Working agents** — Hover over the working count in the dashboard header to see active agents and nested helpers by workspace. Click a row to focus its pane or peek at a background terminal. Only agents reporting their status to Herdr appear. Context gauges and Git details load on hover when available. These optional details use local tools such as Git, lsof, sqlite3 and Python 3 for linked Codex worktrees.
- **Zero dependencies:** pure Node (`>= 18`) collector + native Herdr `gpui-kit` UI.

## Data sources

| Agent | Quotas / limits | Transcript history |
| --- | --- | --- |
| **Claude Code** | `~/.claude/statusline/.usage-cache.json` | `~/.claude/projects/**/*.jsonl` |
| **ChatGPT** (Codex sessions) | `rate_limits` in `~/.codex/sessions/**/*.jsonl` | `~/.codex/{sessions,archived_sessions}/**/*.jsonl` |
| **Antigravity (`agy`)** | `agy usage --json` (cached 2 min; refresh bypasses TTL) | `~/.gemini/antigravity-cli/brain/*/transcript.jsonl` + `conversation_summaries.db` |
| **OpenCode v2** | None | `~/.local/share/opencode/opencode.db` via read-only `sqlite3` |

The dashboard counts OpenCode assistant messages, including reasoning in output and both cache reads and writes. It uses the reported cost (including zero) and estimates missing costs for known models. Session counters can include extra usage without a corresponding message, so dashboard totals may be lower.

## Quota Lab

Open **Quota Lab · Estimate remaining tokens** from the Herdr command palette. This prototype ships as a companion dialog in the same package. It adds no keybinding. The dialog refreshes every minute while open.

**You can close Quota Lab while it learns.** The existing sidebar poll records quota changes once a minute while Herdr is active and visible. Full dashboard scans and Lab refreshes also record readings. Background learning adds no timer, transcript scan, or provider request to the sidebar. The sidebar pauses when the window is hidden or inactive.

The collector keeps 28 days of changed quota readings. Quota Lab matches them to local usage in the same time interval and replays Codex rates from the session logs. It learns separately for each quota pool and window. It groups small changes until usage rises by at least two percentage points, skips intervals without local tokens, and never measures across a reset. A plan or window length change restarts learning.

After three samples, the median tokens per percentage point from up to twelve recent samples gives the estimated capacity and remaining tokens. The displayed range uses the 25th and 75th percentiles of the observed rates. Test error measures how far earlier estimates missed subsequent samples, using the median absolute percentage error over up to twelve tests.

These are estimates for a similar mix of models and cached tokens. A change in workload, usage on other devices, or missing logs can skew them. Raw token totals include cache traffic and are not directly comparable across providers. Output per percentage point helps compare generation at your recent mix.

The activity table includes OpenCode usage by provider from the local `session_message` table in `~/.local/share/opencode/opencode.db` via read-only `sqlite3`. OpenCode contributes no quota samples because provider IDs alone cannot identify the billing account.

## State

`collect.mjs` is the only writer of `~/.local/state/agent-usage-gui/`:

- `agy-quota.json`: the cached Antigravity quota reading.
- `quota-history.json` stores timestamp, pool, window, plan, percentage and reset metadata only. Both fast polls and full scans record changes. With `--no-state`, no history is written.
- `snapshot.json`: the last full scan. The dashboard and sidebar read it on open, and only full runs write it.
- `collect.lock`: held while a run refreshes `agy`, records history, or writes the snapshot. A history update skips a busy lock and retries on the next poll.

Sidebars in several windows and the dashboard can poll at the same time. Only one of them calls `agy`; the others wait briefly and reuse its reading. If a run dies and leaves the lock behind, the next run takes it over once the owning process is gone or the lock is 30 seconds old.

## Install

From the repo root:

```sh
./herdr-modkit install agent-usage-gui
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
