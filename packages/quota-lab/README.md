# Quota Lab

Estimate remaining tokens and compare local usage in an experimental Herdr dialog.

Run `./herdr-modkit install quota-lab` from the repository root. This installs [Agent Usage](../agent-usage-gui) if needed for its collector and quota history. Herdr needs Node.js 18+ and jq is required to install Agent Usage’s shortcut.

Open **Quota Lab · Estimate remaining tokens** from the Herdr command palette. The dialog refreshes every minute while open. Run `./herdr-modkit remove quota-lab` to remove the dialog and keep Agent Usage and its history.

## How estimates work

**You can close Quota Lab while it learns.** The existing sidebar poll records quota changes once a minute while Herdr is active and visible. Full dashboard scans and Lab refreshes also record readings. Background learning adds no timer, transcript scan, or provider request to the sidebar. The sidebar pauses when the window is hidden or inactive.

The collector keeps 28 days of changed quota readings. Quota Lab matches them to local usage in the same time interval and replays Codex rates from the session logs. It learns separately for each quota pool and window. It groups small changes until usage rises by at least two percentage points, skips intervals without local tokens, and never measures across a reset. A plan or window length change restarts learning.

After three samples, the median tokens per percentage point from up to twelve recent samples gives the estimated capacity and remaining tokens. The displayed range uses the 25th and 75th percentiles of the observed rates. Test error measures how far earlier estimates missed subsequent samples, using the median absolute percentage error over up to twelve tests.

These are estimates for a similar mix of models and cached tokens. A change in workload, usage on other devices, or missing logs can skew them. Raw token totals include cache traffic and are not directly comparable across providers. Output per percentage point helps compare generation at your recent mix.

The activity table includes OpenCode usage by provider from the local `session_message` table in `~/.local/share/opencode/opencode.db` via read-only `sqlite3`. OpenCode contributes no quota samples because provider IDs alone cannot identify the billing account.
