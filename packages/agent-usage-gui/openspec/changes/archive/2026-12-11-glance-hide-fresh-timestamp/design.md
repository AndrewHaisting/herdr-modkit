# Design

## Context

`Glance.appendControls` in `glance.js` puts `fmtAgo(this.limitsAt, now)` on the first pool's name line whenever `limitsAt > 0`. Because the widget polls `--limits` every 60 seconds and re-renders on its timer, that label nearly always reads `just now` or `1m ago`. `fmtAgo` is also used by the refresh tooltip (`refreshTooltip`), the dialog header and the dialog's session list. Those uses stay as they are.

## Goals / Non-Goals

**Goals:** hide the sidebar timestamp while limits are fresh, and show it once they are more than 5 minutes old.

**Non-Goals:** changing `fmtAgo`'s output, the refresh tooltip, the rail layout, the dialog, or the 6-hour per-pool `stale` dimming rule.

## Decisions

- **Gate at the call site, not in `fmtAgo`.** `fmtAgo` is shared with the tooltip and dialog, which should keep showing `just now`. Add an exported `sidebarAgo(limitsAt, now)` in `pace.js` that returns `""` unless `limitsAt` is a finite positive number and `now - limitsAt > 5 * 60_000`, and otherwise returns `fmtAgo(limitsAt, now)`. `appendControls` calls it and renders nothing for `""`. Putting it in `pace.js` keeps it testable without GPUI, like the other formatters.
- **Strictly greater than 5 minutes.** "More than 5 minutes stale" means exactly 5:00 still hides it. The first label anyone sees is therefore `5m ago` (5:01 floors to 5 minutes), which is fine.
- **Re-render cadence.** The 60-second poll timer already re-renders the widget, so the timestamp appears within about a minute of crossing the threshold when polls are failing or the data stops advancing. No new timer is needed.

## Risks / Trade-offs

- While polls succeed, the user has no visible sign of freshness except the tooltip. That's the point of the change: no timestamp means the data is fresh.
