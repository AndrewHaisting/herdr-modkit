# Design

## Lost-poll recovery

`Glance.pollInFlight(now)` replaces the bare `this.refreshing` check. It returns true only while a poll started less than `POLL_STUCK_MS` (30s) ago. Past that, it clears `refreshing`, `pendingForce` and `manualRefreshing`. `exec` itself times out at 20s, so a live poll never reaches the limit. The refresh button also calls it on render, so a pinned spinner clears on the next redraw. The 60-second poll timer is what eventually triggers that redraw.

Each poll takes `seq = ++pollSeq`. After `exec` resolves, and in `finally`, a poll whose `seq` is no longer current returns without touching state. That way an abandoned poll finishing late can't undo a newer one.

## Expired windows

`evaluateLimit` already drops `resets` once it has passed (`hasReset` is false), which is why the label fell through to `—`. It now also returns `expired`, so the UI can tell a passed reset from an unknown one. The percentage is the previous window's last reading, so it renders dim like a stale pool instead of in pace colours. The collector is unchanged: the statusline cache is still the source of truth and refreshes on its own.
